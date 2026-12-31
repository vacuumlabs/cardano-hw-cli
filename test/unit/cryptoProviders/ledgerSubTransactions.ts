/* eslint-disable max-len */
import assert from 'assert'
import * as InteropLib from 'cardano-hw-interop-lib'
import Ledger, * as LedgerTypes from '@cardano-foundation/ledgerjs-hw-app-cardano'
import type Transport from '@ledgerhq/hw-transport'
import {LedgerCryptoProvider} from '../../../src/crypto-providers/ledgerCryptoProvider'
import {
  CryptoProvider,
  SigningMode,
  TxSigningParameters,
} from '../../../src/crypto-providers/cryptoProvider'
import {
  getSubTxBodyHash,
  getTxBodyHash,
} from '../../../src/crypto-providers/util'
import {validateWitnessing} from '../../../src/crypto-providers/witnessingValidation'
import {NETWORKS} from '../../../src/constants'
import {BIP32Path, CardanoEra, XPubKeyCborHex} from '../../../src/basicTypes'
import {
  HwSigningData,
  HwSigningType,
} from '../../../src/command-parser/argTypes'
import {Errors} from '../../../src/errors'

// golden file tx_signed_with_sub_tx_out of cardano-cli (commit d9730d8)
const txWithSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498100018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381b00000da475d6a980021a00030d40178183a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400f6a100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd158403dde55a3a5b5619a2cda5da074df1bb27279d4f61fe91c5c6e91f7bac6a53857aadadf79a3559f7e0dce8420e8b53a9351ec1e2299b1bba362d941251577330af6'
const nestedWitnessSetHex =
  'a100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400'

// An ordinary tx (inputs/outputs/fee/ttl), no certificates.
const ordinaryTxCborHex =
  '83a40081825820941a33cf9d39bba4102c4eff8bd54efd72cf93e65a023a4475ba48a58fc0de000001818258390114c16d7f43243bd81478e68b9db53a8528fd4fb1078d58d54a7f11241d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1a002b2b4b021a00029b75031a00a8474ca0f6'

const testXPubKeyCborHex =
  '58400d94fa4489745249e9cd999c907f2692e0e5c7ac868a960312ed5d480c59f2dc231adc1ee85703f714abe70c6d95f027e76ee947f361cbb72a155ac8cad6d23f' as XPubKeyCborHex
// blake2b-224 hash of the public key inside testXPubKeyCborHex
const testKeyHashHex =
  'dc0b21682c420507046b81d94fc72b756350b1682ba8020c5b5c5fa3'
const testKeyHash = Buffer.from(testKeyHashHex, 'hex') as InteropLib.KeyHash
const scriptHashHex = '0241f2d196f52a92fbd2183d03b370c30b6960cfdeae364ffabac889'

const paymentPath = [2147485500, 2147485463, 2147483648, 0, 0] as BIP32Path // 1852'/1815'/0'/0/0
const paymentSigningFile: HwSigningData = {
  type: HwSigningType.Payment,
  path: paymentPath,
  cborXPubKeyHex: testXPubKeyCborHex,
}

const network = NETWORKS.TESTNET_PREPROD
// testnet enterprise address of the test key, i.e. an own address
const ownAddress = Buffer.from(`60${testKeyHashHex}`, 'hex')
// testnet enterprise address with a script payment part and the same hash
const scriptAddress = Buffer.from(`70${testKeyHashHex}`, 'hex')
const rewardAccount = Buffer.from(
  `e0${testKeyHashHex}`,
  'hex',
) as InteropLib.RewardAccount

const output = (address: Buffer): InteropLib.TransactionOutput => ({
  format: InteropLib.TxOutputFormat.ARRAY_LEGACY,
  address,
  amount: {
    type: InteropLib.AmountType.WITHOUT_MULTIASSET,
    coin: BigInt(1) as InteropLib.Uint,
  },
})

const keyCredential: InteropLib.Credential = {
  type: InteropLib.CredentialType.KEY_HASH,
  keyHash: testKeyHash,
}

const vote = (voter: InteropLib.Voter): InteropLib.VoterVotes => ({
  voter,
  votes: [
    {
      govActionId: {
        transactionId: Buffer.alloc(
          32,
        ) as InteropLib.GovActionId['transactionId'],
        index: BigInt(0) as InteropLib.Uint,
      },
      votingProcedure: {voteOption: InteropLib.VoteOption.YES, anchor: null},
    },
  ],
})

// the cardano-cli transaction, with the test key in all elements of the nested sub-transaction
// body
const makeTx = (
  changeNestedBody: (
    body: InteropLib.SubTransactionBody,
  ) => InteropLib.SubTransactionBody = (body) => body,
): InteropLib.Transaction => {
  const tx = InteropLib.decodeTx(Buffer.from(txWithSubTxCborHex, 'hex'))
  const subTxs = tx.body.subTransactions!
  const [subTx] = subTxs.items
  const nestedBody: InteropLib.SubTransactionBody = {
    ...subTx.body,
    outputs: [output(ownAddress), output(scriptAddress)],
    certificates: {
      items: [
        {
          type: InteropLib.CertificateType.STAKE_DEREGISTRATION,
          stakeCredential: keyCredential,
        },
        {
          type: InteropLib.CertificateType.VOTE_DELEGATION,
          stakeCredential: keyCredential,
          dRep: {type: InteropLib.DRepType.KEY_HASH, keyHash: testKeyHash},
        },
        {
          type: InteropLib.CertificateType.POOL_RETIREMENT,
          poolKeyHash: testKeyHash,
          epoch: BigInt(10) as InteropLib.Uint,
        },
      ],
      hasTag: true,
    } as InteropLib.TransactionBody['certificates'],
    withdrawals: [{rewardAccount, amount: BigInt(5) as InteropLib.Uint}],
    directDeposits: [{rewardAccount, amount: BigInt(6) as InteropLib.Uint}],
    accountBalanceIntervals: [
      {
        rewardAccount,
        type: InteropLib.AccountBalanceIntervalType.EXACT,
        balance: BigInt(7) as InteropLib.Uint,
      },
    ],
    votingProcedures: [
      vote({type: InteropLib.VoterType.DREP_KEY, hash: testKeyHash}),
      vote({type: InteropLib.VoterType.STAKE_POOL, hash: testKeyHash}),
    ],
    // cardano-cli encodes required signers as credentials
    requiredSigners: {
      ...subTx.body.requiredSigners!,
      items: [keyCredential],
    } as InteropLib.RequiredSigners,
    requiredTopLevelGuards: [
      {credential: keyCredential, datum: null},
      {
        credential: {
          type: InteropLib.CredentialType.SCRIPT_HASH,
          scriptHash: Buffer.from(
            scriptHashHex,
            'hex',
          ) as InteropLib.ScriptHash,
        },
        datum: 42,
      },
    ],
  }
  return {
    ...tx,
    body: {
      ...tx.body,
      subTransactions: {
        ...subTxs,
        // the original CBOR would keep the body of the cardano-cli sub-transaction
        items: [
          {
            ...subTx,
            body: changeNestedBody(nestedBody),
            originalCbor: undefined,
          },
        ],
      },
    },
  }
}

const withFields = (
  fields: Partial<InteropLib.TransactionBody>,
): InteropLib.Transaction => {
  const tx = InteropLib.decodeTx(Buffer.from(ordinaryTxCborHex, 'hex'))
  return {...tx, body: {...tx.body, ...fields}}
}

const signingParameters = (
  tx: InteropLib.Transaction,
  signingMode = SigningMode.ORDINARY_TRANSACTION,
): TxSigningParameters => ({
  signingMode,
  tx,
  txBodyHashHex: getTxBodyHash(tx.body),
  hwSigningFileData: [paymentSigningFile],
  network,
  era: CardanoEra.DIJKSTRA,
})

// LedgerCryptoProvider.witnessTx adds the details of an error to a general message
const errorWithDetails = (error: Errors): RegExp =>
  new RegExp(`Details: Error: ${error.replace(/[()]/g, '\\$&')}$`)

const fakeTransport = {
  decorateAppAPIMethods: () => undefined,
} as unknown as Transport

// ledgerjs checks the Ledger app version before it sends a request to the device
const unsupportedError = (feature: string) =>
  new LedgerTypes.DeviceVersionUnsupported(
    `${feature} not supported by Ledger app version 7.1.0.`,
  )
const failedWith = (error: Error): RegExp =>
  new RegExp(`Details: ${error.name}: ${error.message.replace(/\./g, '\\.')}$`)

describe('Ledger: sub-transactions and required top-level guards', () => {
  const originalSignTransaction = Ledger.prototype.signTransaction
  let deviceError: Error | undefined
  let request: LedgerTypes.SignTransactionRequest | undefined
  // the body that the fake device hashes
  let deviceTxBody: InteropLib.TransactionBody
  let cryptoProvider: CryptoProvider

  beforeEach(async () => {
    deviceError = undefined
    request = undefined
    Ledger.prototype.signTransaction = (r) => {
      request = r
      if (deviceError) return Promise.reject(deviceError)
      return Promise.resolve({
        txHashHex: getTxBodyHash(deviceTxBody),
        witnesses: [],
        auxiliaryDataSupplement: null,
      })
    }
    cryptoProvider = await LedgerCryptoProvider(fakeTransport)
  })

  afterEach(() => {
    Ledger.prototype.signTransaction = originalSignTransaction
  })

  const witness = async (
    tx: InteropLib.Transaction,
    signingMode = SigningMode.ORDINARY_TRANSACTION,
  ) => {
    deviceTxBody = tx.body
    await cryptoProvider.witnessTx(signingParameters(tx, signingMode), [
      paymentSigningFile,
    ])
    return request as LedgerTypes.SignTransactionRequest
  }

  it('maps a nested sub-transaction with key hashes, also if signing files match them', async () => {
    const {tx} = await witness(makeTx())
    assert.strictEqual(tx.subTransactions?.length, 1)
    const nested = tx.subTransactions![0]

    assert.strictEqual(nested.tagCborSets, true)
    assert.strictEqual(nested.witnessSetHex, nestedWitnessSetHex)
    assert.strictEqual(nested.auxiliaryDataHex, null)

    const {body} = nested
    assert.deepStrictEqual(
      body.inputs.map((input) => input.path),
      [null],
    )
    assert.deepStrictEqual(body.outputs[0].destination, {
      type: LedgerTypes.TxOutputDestinationType.DEVICE_OWNED,
      params: {
        type: LedgerTypes.AddressType.ENTERPRISE_KEY,
        params: {spendingPath: paymentPath, stakingPath: undefined},
      },
    })
    assert.deepStrictEqual(body.outputs[1].destination, {
      type: LedgerTypes.TxOutputDestinationType.THIRD_PARTY,
      params: {addressHex: scriptAddress.toString('hex')},
    })
    const keyHashCredential = {
      type: LedgerTypes.CredentialParamsType.KEY_HASH,
      keyHashHex: testKeyHashHex,
    }
    assert.deepStrictEqual(body.certificates, [
      {
        type: LedgerTypes.CertificateType.STAKE_DEREGISTRATION,
        params: {stakeCredential: keyHashCredential},
      },
      {
        type: LedgerTypes.CertificateType.VOTE_DELEGATION,
        params: {
          stakeCredential: keyHashCredential,
          dRep: {
            type: LedgerTypes.DRepParamsType.KEY_HASH,
            keyHashHex: testKeyHashHex,
          },
        },
      },
      {
        type: LedgerTypes.CertificateType.STAKE_POOL_RETIREMENT,
        params: {poolKeyHash: testKeyHashHex, retirementEpoch: '10'},
      },
    ])
    assert.deepStrictEqual(body.withdrawals, [
      {stakeCredential: keyHashCredential, amount: '5'},
    ])
    assert.deepStrictEqual(body.directDeposits, [
      {stakeCredential: keyHashCredential, amount: '6'},
    ])
    assert.deepStrictEqual(body.accountBalanceIntervals, [
      {
        type: LedgerTypes.AccountBalanceIntervalType.EXACT,
        stakeCredential: keyHashCredential,
        balance: '7',
      },
    ])
    assert.deepStrictEqual(
      body.votingProcedures?.map((voterVotes) => voterVotes.voter),
      [
        {
          type: LedgerTypes.VoterType.DREP_KEY_HASH,
          keyHashHex: testKeyHashHex,
        },
        {
          type: LedgerTypes.VoterType.STAKE_POOL_KEY_HASH,
          keyHashHex: testKeyHashHex,
        },
      ],
    )
    assert.deepStrictEqual(body.requiredSigners, [
      {type: LedgerTypes.TxRequiredSignerType.HASH, hashHex: testKeyHashHex},
    ])
    assert.strictEqual(
      body.requiredSignersFormat,
      LedgerTypes.RequiredSignersFormat.CREDENTIALS,
    )
    assert.deepStrictEqual(body.requiredTopLevelGuards, [
      {credential: keyHashCredential, datumHex: null},
      {
        credential: {
          type: LedgerTypes.CredentialParamsType.SCRIPT_HASH,
          scriptHashHex,
        },
        datumHex: '182a',
      },
    ])
    assert.strictEqual(body.ttl, '99999')
    assert.ok(!('fee' in body))
  })

  it('maps an own output of a nested sub-transaction in all signing modes', async () => {
    const {tx, signingMode} = await witness(
      makeTx(),
      SigningMode.MULTISIG_TRANSACTION,
    )
    assert.strictEqual(
      signingMode,
      LedgerTypes.TransactionSigningMode.MULTISIG_TRANSACTION,
    )
    assert.strictEqual(
      tx.subTransactions![0].body.outputs[0].destination.type,
      LedgerTypes.TxOutputDestinationType.DEVICE_OWNED,
    )
  })

  it('maps the set tags of the top-level body and of a nested sub-transaction separately', async () => {
    // hw-cli takes the set tags of a body from its inputs
    const untaggedNested = await witness(
      makeTx((body) => ({...body, inputs: {...body.inputs, hasTag: false}})),
    )
    assert.deepStrictEqual(untaggedNested.options, {tagCborSets: true})
    assert.strictEqual(untaggedNested.tx.subTransactions![0].tagCborSets, false)

    const tx = makeTx()
    const untaggedTopLevel = await witness({
      ...tx,
      body: {...tx.body, inputs: {...tx.body.inputs, hasTag: false}},
    })
    assert.deepStrictEqual(untaggedTopLevel.options, {tagCborSets: false})
    assert.strictEqual(
      untaggedTopLevel.tx.subTransactions![0].tagCborSets,
      true,
    )
  })

  it('keeps the order of nested sub-transactions', async () => {
    // input/dijkstra/tx/sub-tx-order/signed.tx of cardano-hw-interop-lib: the sub-transactions
    // spend the inputs #5, #6 and #4
    const txWithThreeSubTxsCborHex =
      '83a400d90102818258201aed29203ce182d05b6a02ddec2c5066df2c96d0c5de22e2c641199025edc70c07018182581d60dbdb6806416eb1771e853858591359fd70bade8a2a9cc7ff152b72391a02f7e340021a00030d40178383a200d90102818258201aed29203ce182d05b6a02ddec2c5066df2c96d0c5de22e2c641199025edc70c05018182581d60dbdb6806416eb1771e853858591359fd70bade8a2a9cc7ff152b72391a02faf080a100d9010281825820e192f7769517ff0940f9bbbceef8dc6ed38d691a6366ecc349194e6b8cc28098584099f2355c2ef1fff3ce8f7a19b0981cc5788463f8b9552fe3b16715c6af6cf2ca52b7375becb6cedcf8b875b3a5b0bbf608def0ecae7393e8f75e91a64d7ee508f683a200d90102818258201aed29203ce182d05b6a02ddec2c5066df2c96d0c5de22e2c641199025edc70c06018182581d60dbdb6806416eb1771e853858591359fd70bade8a2a9cc7ff152b72391a02faf080a100d9010281825820e192f7769517ff0940f9bbbceef8dc6ed38d691a6366ecc349194e6b8cc2809858405292b1f70bf6ef062ec1f4ab9f6a647f36b28c23c4117946d50b57f3af0111ff77d917298e001e891cafe2011c8d3a33a1665711797cc22e31e23d8d3efc2d07f683a200d90102818258201aed29203ce182d05b6a02ddec2c5066df2c96d0c5de22e2c641199025edc70c04018182581d60dbdb6806416eb1771e853858591359fd70bade8a2a9cc7ff152b72391a02faf080a100d9010281825820e192f7769517ff0940f9bbbceef8dc6ed38d691a6366ecc349194e6b8cc280985840e18c055cc95c83d583afbdcb4effa60ac3d7270655fb3eb8c21423541636183bff5779991409c1759cb591d63ccae1782bafef0b6311e04495cd1b5b4c729b0bf6a100d9010281825820e192f7769517ff0940f9bbbceef8dc6ed38d691a6366ecc349194e6b8cc2809858407ac9bc3a2ab4c118b7d19a319431a2a3a96bf02894cc46c63f30031a4bffa9901ee374782024dec32517549d08450caf0ebf87419de43a29e2aac114b99b5b00f6'
    const {tx} = await witness(
      InteropLib.decodeTx(Buffer.from(txWithThreeSubTxsCborHex, 'hex')),
    )
    assert.deepStrictEqual(
      tx.subTransactions?.map(({body}) => body.inputs[0].outputIndex),
      [5, 6, 4],
    )
  })

  it('maps a transaction without sub-transactions and guards as before', async () => {
    const tx = InteropLib.decodeTx(Buffer.from(ordinaryTxCborHex, 'hex'))
    const {tx: ledgerTx} = await witness(tx)
    assert.strictEqual(ledgerTx.fee, '170869')
    assert.strictEqual(ledgerTx.subTransactions, undefined)
    assert.deepStrictEqual(
      ledgerTx.inputs.map((input) => input.path),
      [null],
    )
  })

  it('maps direct deposits with a path if a signing file matches the account', async () => {
    const tx = InteropLib.decodeTx(Buffer.from(ordinaryTxCborHex, 'hex'))
    const thirdPartyKeyHashHex = 'ab'.repeat(28)
    const directDeposits = [
      `e0${thirdPartyKeyHashHex}`,
      `e0${testKeyHashHex}`,
      `f0${scriptHashHex}`,
    ].map((accountHex, i) => ({
      rewardAccount: Buffer.from(accountHex, 'hex') as InteropLib.RewardAccount,
      amount: BigInt(i) as InteropLib.Uint,
    }))
    const {tx: ledgerTx} = await witness({
      ...tx,
      body: {...tx.body, directDeposits},
    })
    assert.deepStrictEqual(ledgerTx.directDeposits, [
      {
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.KEY_HASH,
          keyHashHex: thirdPartyKeyHashHex,
        },
        amount: '0',
      },
      {
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.KEY_PATH,
          keyPath: paymentPath,
        },
        amount: '1',
      },
      {
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.SCRIPT_HASH,
          scriptHashHex,
        },
        amount: '2',
      },
    ])

    const {tx: multisigTx} = await witness(
      {...tx, body: {...tx.body, directDeposits: directDeposits.slice(0, 1)}},
      SigningMode.MULTISIG_TRANSACTION,
    )
    assert.deepStrictEqual(
      multisigTx.directDeposits,
      ledgerTx.directDeposits?.slice(0, 1),
    )
  })

  it('maps each type of account balance interval', async () => {
    const tx = InteropLib.decodeTx(Buffer.from(ordinaryTxCborHex, 'hex'))
    const uint = (n: number) => BigInt(n) as InteropLib.Uint
    const account = (accountHex: string) =>
      Buffer.from(accountHex, 'hex') as InteropLib.RewardAccount
    const thirdPartyKeyHashHex = 'ab'.repeat(28)
    const keyHashCredential = {
      type: LedgerTypes.CredentialParamsType.KEY_HASH,
      keyHashHex: thirdPartyKeyHashHex,
    }
    const {tx: ledgerTx} = await witness({
      ...tx,
      body: {
        ...tx.body,
        accountBalanceIntervals: [
          {
            rewardAccount: account(`e0${thirdPartyKeyHashHex}`),
            type: InteropLib.AccountBalanceIntervalType.EXACT,
            balance: uint(0),
          },
          {
            rewardAccount: account(`e0${testKeyHashHex}`),
            type: InteropLib.AccountBalanceIntervalType.LOWER_BOUND,
            lowerBound: uint(5),
          },
          {
            rewardAccount: account(`f0${scriptHashHex}`),
            type: InteropLib.AccountBalanceIntervalType.UPPER_BOUND,
            upperBound: uint(6),
          },
          {
            rewardAccount: account(`e0${thirdPartyKeyHashHex}`),
            type: InteropLib.AccountBalanceIntervalType.BOTH_BOUNDS,
            lowerBound: uint(5),
            upperBound: uint(6),
          },
        ],
      },
    })
    assert.deepStrictEqual(ledgerTx.accountBalanceIntervals, [
      {
        type: LedgerTypes.AccountBalanceIntervalType.EXACT,
        stakeCredential: keyHashCredential,
        balance: '0',
      },
      {
        type: LedgerTypes.AccountBalanceIntervalType.LOWER_BOUND,
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.KEY_PATH,
          keyPath: paymentPath,
        },
        lowerBound: '5',
      },
      {
        type: LedgerTypes.AccountBalanceIntervalType.UPPER_BOUND,
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.SCRIPT_HASH,
          scriptHashHex,
        },
        upperBound: '6',
      },
      {
        type: LedgerTypes.AccountBalanceIntervalType.BOTH_BOUNDS,
        stakeCredential: keyHashCredential,
        lowerBound: '5',
        upperBound: '6',
      },
    ])
  })

  it('maps starting account balance intervals', async () => {
    const tx = InteropLib.decodeTx(Buffer.from(ordinaryTxCborHex, 'hex'))
    const {tx: ledgerTx} = await witness({
      ...tx,
      body: {
        ...tx.body,
        startingAccountBalanceIntervals: [
          {
            rewardAccount,
            type: InteropLib.AccountBalanceIntervalType.LOWER_BOUND,
            lowerBound: BigInt(5) as InteropLib.Uint,
          },
        ],
      },
    })
    assert.deepStrictEqual(ledgerTx.startingAccountBalanceIntervals, [
      {
        type: LedgerTypes.AccountBalanceIntervalType.LOWER_BOUND,
        stakeCredential: {
          type: LedgerTypes.CredentialParamsType.KEY_PATH,
          keyPath: paymentPath,
        },
        lowerBound: '5',
      },
    ])
    assert.strictEqual(ledgerTx.accountBalanceIntervals, undefined)
  })

  it('rejects a pool registration certificate in a nested sub-transaction body', async () => {
    const poolRegistrationTx = InteropLib.decodeTx(
      Buffer.from(
        '83a500818258203b40265111d8bb3c3c608d95b3a0bf83461ace32d79336579a1939b3aad1c0b7000181825839017cb05fce110fb999f01abb4f62bc455e217d4a51fde909fa9aea545443ac53c046cf6a42095e3c60310fa802771d0672f8fe2d1861138b090102182a030a04818a03581c13381d918ec0283ceeff60f7f4fc21e1540e053ccf8a77307a7a32ad582007821cd344d7fd7e3ae5f2ed863218cb979ff1d59e50c4276bdc479b0d0844501b0000000ba43b74001a1443fd00d81e82031864581de1794d9b3408c9fb67b950a48a0690f070f117e9978f7fc1d120fc58ad82581c1d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c581c794d9b3408c9fb67b950a48a0690f070f117e9978f7fc1d120fc58ad80f6a0f6',
        'hex',
      ),
    )
    const tx = makeTx((body) => ({
      ...body,
      certificates: poolRegistrationTx.body.certificates,
    }))
    await assert.rejects(() => witness(tx), {
      message: errorWithDetails(Errors.NestedSubTxPoolRegistrationNotAllowed),
    })
  })

  it('rejects a nested sub-transaction body with another network id', () => {
    const withNetworkId = (networkId: number) =>
      makeTx((body) => ({
        ...body,
        networkId: networkId as InteropLib.Uint,
      }))
    validateWitnessing(signingParameters(withNetworkId(network.networkId)))
    assert.throws(
      () =>
        validateWitnessing(
          signingParameters(withNetworkId(NETWORKS.MAINNET.networkId)),
        ),
      {message: Errors.NetworkIdMismatchError},
    )
  })

  const otherNetworkRewardAccount = Buffer.from(
    `e1${testKeyHashHex}`,
    'hex',
  ) as InteropLib.RewardAccount
  const otherNetworkInterval: InteropLib.AccountBalanceInterval = {
    rewardAccount: otherNetworkRewardAccount,
    type: InteropLib.AccountBalanceIntervalType.EXACT,
    balance: BigInt(1) as InteropLib.Uint,
  }
  const otherNetworkItem = {
    rewardAccount: otherNetworkRewardAccount,
    amount: BigInt(1) as InteropLib.Uint,
  }
  const otherNetworkCases: {
    testName: string
    tx: InteropLib.Transaction
  }[] = [
    {
      testName: 'a withdrawal',
      tx: withFields({withdrawals: [otherNetworkItem]}),
    },
    {
      testName: 'a direct deposit',
      tx: withFields({directDeposits: [otherNetworkItem]}),
    },
    {
      testName: 'an account balance interval',
      tx: withFields({accountBalanceIntervals: [otherNetworkInterval]}),
    },
    {
      testName: 'a starting account balance interval',
      tx: withFields({startingAccountBalanceIntervals: [otherNetworkInterval]}),
    },
    {
      testName: 'a direct deposit of a nested sub-transaction',
      tx: makeTx((body) => ({...body, directDeposits: [otherNetworkItem]})),
    },
  ]
  for (const {testName, tx} of otherNetworkCases) {
    it(`rejects ${testName} with a reward account of another network`, () => {
      assert.throws(() => validateWitnessing(signingParameters(tx)), {
        message: Errors.RewardAccountNetworkIdMismatchError,
      })
    })
  }

  it('rejects sub-transactions with the error of ledgerjs if the Ledger app does not support them', async () => {
    deviceError = unsupportedError('Sub-transactions')
    await assert.rejects(() => witness(makeTx()), {
      message: failedWith(deviceError),
    })
  })

  it('rejects required top-level guards with the error of ledgerjs if the Ledger app does not support them', async () => {
    deviceError = unsupportedError('Required top-level guards')
    await assert.rejects(() => witness(makeTx()), {
      message: failedWith(deviceError),
    })
  })
})

describe('Ledger: sub-transaction alone', () => {
  // golden/dijkstra/transaction/sub-transaction/unsigned_out of the cardano-cli repository
  const unwitnessedSubTxCborHex =
    '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6'
  const originalSignSubTransaction = Ledger.prototype.signSubTransaction
  let deviceError: Error | undefined
  let request: LedgerTypes.SignSubTransactionRequest | undefined
  let deviceTxHashHex: string
  let cryptoProvider: CryptoProvider

  // the cardano-cli sub-transaction, with the test key as an own output, a guard and a required
  // top-level guard
  const subTx = ((): InteropLib.SubTransaction => {
    const decoded = InteropLib.decodeSubTx(
      Buffer.from(unwitnessedSubTxCborHex, 'hex'),
    )
    return {
      ...decoded,
      body: {
        ...decoded.body,
        outputs: [output(ownAddress)],
        requiredSigners: {
          ...decoded.body.requiredSigners!,
          items: [keyCredential],
        } as InteropLib.RequiredSigners,
        requiredTopLevelGuards: [{credential: keyCredential, datum: null}],
      },
    }
  })()
  const subTxIdHex = getSubTxBodyHash(subTx.body)

  beforeEach(async () => {
    deviceError = undefined
    request = undefined
    deviceTxHashHex = subTxIdHex
    Ledger.prototype.signSubTransaction = (r) => {
      request = r
      if (deviceError) return Promise.reject(deviceError)
      return Promise.resolve({
        txHashHex: deviceTxHashHex,
        witnesses: [],
        auxiliaryDataSupplement: null,
      })
    }
    cryptoProvider = await LedgerCryptoProvider(fakeTransport)
  })

  afterEach(() => {
    Ledger.prototype.signSubTransaction = originalSignSubTransaction
  })

  const witnessSubTx = () =>
    cryptoProvider.witnessSubTx(
      {
        signingMode: SigningMode.ORDINARY_TRANSACTION,
        subTx,
        subTxIdHex,
        hwSigningFileData: [paymentSigningFile],
        network,
        era: CardanoEra.DIJKSTRA,
      },
      [paymentSigningFile],
    )

  it('maps the sub-transaction body with the rules of its signing mode', async () => {
    await witnessSubTx()
    const {tx, signingMode, additionalWitnessPaths, options} =
      request as LedgerTypes.SignSubTransactionRequest
    assert.strictEqual(
      signingMode,
      LedgerTypes.TransactionSigningMode.ORDINARY_TRANSACTION,
    )
    assert.deepStrictEqual(additionalWitnessPaths, [paymentPath])
    assert.deepStrictEqual(options, {tagCborSets: true})
    assert.ok(!('fee' in tx))
    assert.ok(!('subTransactions' in tx))
    assert.strictEqual(
      tx.outputs[0].destination.type,
      LedgerTypes.TxOutputDestinationType.DEVICE_OWNED,
    )
    // in the ordinary signing mode, a key hash with a signing file is sent as a path
    assert.deepStrictEqual(tx.requiredSigners, [
      {type: LedgerTypes.TxRequiredSignerType.PATH, path: paymentPath},
    ])
    assert.deepStrictEqual(tx.requiredTopLevelGuards, [
      {
        credential: {
          type: LedgerTypes.CredentialParamsType.KEY_PATH,
          keyPath: paymentPath,
        },
        datumHex: null,
      },
    ])
  })

  it('rejects a sub-transaction ID that differs from the sub-transaction body hash', async () => {
    deviceTxHashHex = '00'.repeat(32)
    await assert.rejects(witnessSubTx, {
      message: errorWithDetails(Errors.TxSerializationMismatchError),
    })
  })

  it('rejects a sub-transaction with the error of ledgerjs if the Ledger app does not support sub-transactions', async () => {
    deviceError = unsupportedError('Sub-transaction signing')
    await assert.rejects(witnessSubTx, {message: failedWith(deviceError)})
  })
})
