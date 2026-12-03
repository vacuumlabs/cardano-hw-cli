/* eslint-disable max-len */
import assert from 'assert'
import * as InteropLib from 'cardano-hw-interop-lib'
import {
  determineSubTxSigningMode,
  getSubTxBodyHash,
} from '../../../src/crypto-providers/util'
import {validateWitnessing} from '../../../src/crypto-providers/witnessingValidation'
import {SigningMode} from '../../../src/crypto-providers/cryptoProvider'
import {Errors} from '../../../src/errors'
import {NETWORKS} from '../../../src/constants'
import {BIP32Path, CardanoEra, XPubKeyCborHex} from '../../../src/basicTypes'
import {
  HwSigningData,
  HwSigningType,
} from '../../../src/command-parser/argTypes'

// golden/dijkstra/transaction/sub-transaction/unsigned_out of the cardano-cli repository
// (commit d9730d8) and its sub-transaction ID (txid_out)
const unwitnessedSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6'
const unwitnessedSubTxId =
  '1c05fde8557331bac214521ace4e05bc8b2195acf33a050dfd5f11d3f943ecf8'

// A tx containing a stake pool registration certificate.
const poolRegistrationTxCborHex =
  '83a500818258203b40265111d8bb3c3c608d95b3a0bf83461ace32d79336579a1939b3aad1c0b7000181825839017cb05fce110fb999f01abb4f62bc455e217d4a51fde909fa9aea545443ac53c046cf6a42095e3c60310fa802771d0672f8fe2d1861138b090102182a030a04818a03581c13381d918ec0283ceeff60f7f4fc21e1540e053ccf8a77307a7a32ad582007821cd344d7fd7e3ae5f2ed863218cb979ff1d59e50c4276bdc479b0d0844501b0000000ba43b74001a1443fd00d81e82031864581de1794d9b3408c9fb67b950a48a0690f070f117e9978f7fc1d120fc58ad82581c1d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c581c794d9b3408c9fb67b950a48a0690f070f117e9978f7fc1d120fc58ad80f6a0f6'

const testXPubKeyCborHex =
  '58400d94fa4489745249e9cd999c907f2692e0e5c7ac868a960312ed5d480c59f2dc231adc1ee85703f714abe70c6d95f027e76ee947f361cbb72a155ac8cad6d23f' as XPubKeyCborHex

const paymentSigningFile: HwSigningData = {
  type: HwSigningType.Payment,
  path: [2147485500, 2147485463, 2147483648, 0, 0] as BIP32Path, // 1852'/1815'/0'/0/0
  cborXPubKeyHex: testXPubKeyCborHex,
}

const byronSigningFile: HwSigningData = {
  type: HwSigningType.Payment,
  path: [2147483692, 2147485463, 2147483648, 0, 0] as BIP32Path, // 44'/1815'/0'/0/0
  cborXPubKeyHex: testXPubKeyCborHex,
}

const multisigSigningFile: HwSigningData = {
  type: HwSigningType.MultiSig,
  path: [2147485502, 2147485463, 2147483648, 0, 0] as BIP32Path, // 1854'/1815'/0'/0/0
  cborXPubKeyHex: testXPubKeyCborHex,
}

const subTx = InteropLib.decodeSubTx(
  Buffer.from(unwitnessedSubTxCborHex, 'hex'),
)

describe('Sub-transaction alone', () => {
  it('the sub-transaction ID is the hash of the sub-transaction body', () => {
    assert.strictEqual(getSubTxBodyHash(subTx.body), unwitnessedSubTxId)
  })

  it('follows the signing mode rules of a transaction body', () => {
    assert.strictEqual(
      determineSubTxSigningMode(subTx.body, [paymentSigningFile]),
      SigningMode.ORDINARY_TRANSACTION,
    )
    assert.strictEqual(
      determineSubTxSigningMode(subTx.body, [multisigSigningFile]),
      SigningMode.MULTISIG_TRANSACTION,
    )
    const withReferenceInputs: InteropLib.SubTransactionBody = {
      ...subTx.body,
      referenceInputs: subTx.body
        .inputs as unknown as InteropLib.SubTransactionBody['referenceInputs'],
    }
    assert.strictEqual(
      determineSubTxSigningMode(withReferenceInputs, [paymentSigningFile]),
      SigningMode.PLUTUS_TRANSACTION,
    )
  })

  it('signs a Plutus sub-transaction in the PLUTUS signing mode', () => {
    const scriptDataHash = Buffer.alloc(
      32,
      0xaa,
    ) as InteropLib.SubTransactionBody['scriptDataHash']
    // a script spend alone has key credentials only
    const withScriptDataHash: InteropLib.SubTransactionBody = {
      ...subTx.body,
      scriptDataHash,
    }
    assert.strictEqual(
      determineSubTxSigningMode(withScriptDataHash, [paymentSigningFile]),
      SigningMode.PLUTUS_TRANSACTION,
    )
    assert.strictEqual(
      determineSubTxSigningMode(withScriptDataHash, [multisigSigningFile]),
      SigningMode.PLUTUS_TRANSACTION,
    )
    // a withdrawal from a script-hash reward account (testnet)
    const withScriptWithdrawal: InteropLib.SubTransactionBody = {
      ...withScriptDataHash,
      withdrawals: [
        {
          rewardAccount: Buffer.concat([
            Buffer.from('f0', 'hex'),
            Buffer.alloc(28, 0xbb),
          ]) as InteropLib.RewardAccount,
          amount: BigInt(0) as InteropLib.Uint,
        },
      ],
    }
    assert.strictEqual(
      determineSubTxSigningMode(withScriptWithdrawal, [paymentSigningFile]),
      SigningMode.PLUTUS_TRANSACTION,
    )
    validateWitnessing({
      signingMode: SigningMode.PLUTUS_TRANSACTION,
      subTx: {...subTx, body: withScriptWithdrawal},
      subTxIdHex: getSubTxBodyHash(withScriptWithdrawal),
      network: NETWORKS.TESTNET_PREPROD,
      era: CardanoEra.DIJKSTRA,
      hwSigningFileData: [paymentSigningFile],
    })
    const withReferenceInputs: InteropLib.SubTransactionBody = {
      ...withScriptWithdrawal,
      referenceInputs: subTx.body
        .inputs as unknown as InteropLib.SubTransactionBody['referenceInputs'],
    }
    assert.strictEqual(
      determineSubTxSigningMode(withReferenceInputs, [paymentSigningFile]),
      SigningMode.PLUTUS_TRANSACTION,
    )
    // without a script data hash, the script withdrawal needs the unrestricted mode
    assert.strictEqual(
      determineSubTxSigningMode(
        {...withScriptWithdrawal, scriptDataHash: undefined},
        [paymentSigningFile],
      ),
      SigningMode.UNRESTRICTED,
    )
  })

  it('rejects the pool signing modes', () => {
    const poolRegistrationTx = InteropLib.decodeTx(
      Buffer.from(poolRegistrationTxCborHex, 'hex'),
    )
    const withPoolRegistration: InteropLib.SubTransactionBody = {
      ...subTx.body,
      certificates: poolRegistrationTx.body.certificates,
    }
    assert.throws(() => determineSubTxSigningMode(withPoolRegistration, []), {
      message: Errors.SubTxPoolSigningModeNotAllowed,
    })
  })

  it('rejects Byron witnesses', () => {
    assert.throws(
      () => determineSubTxSigningMode(subTx.body, [byronSigningFile]),
      {message: Errors.SubTxByronWitnessUnsupported},
    )
  })

  it('validates the signing files against the sub-transaction body', () => {
    const params = {
      signingMode: SigningMode.ORDINARY_TRANSACTION,
      subTx,
      subTxIdHex: unwitnessedSubTxId,
      network: NETWORKS.TESTNET_PREPROD,
      era: CardanoEra.DIJKSTRA,
    }
    validateWitnessing({...params, hwSigningFileData: [paymentSigningFile]})
    assert.throws(
      () =>
        validateWitnessing({
          ...params,
          hwSigningFileData: [paymentSigningFile, multisigSigningFile],
        }),
      {message: Errors.TooManyMultisigSigningFilesError},
    )
    assert.throws(
      () =>
        validateWitnessing({
          ...params,
          network: NETWORKS.MAINNET,
          subTx: {
            ...subTx,
            body: {...subTx.body, networkId: BigInt(0) as InteropLib.Uint},
          },
          hwSigningFileData: [paymentSigningFile],
        }),
      {message: Errors.NetworkIdMismatchError},
    )
  })
})
