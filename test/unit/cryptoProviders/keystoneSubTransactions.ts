/* eslint-disable max-len */
import assert from 'assert'
import * as InteropLib from 'cardano-hw-interop-lib'
import {KeystoneCryptoProvider} from '../../../src/crypto-providers/keystoneCryptoProvider'
import {SigningMode} from '../../../src/crypto-providers/cryptoProvider'
import {getTxBodyHash} from '../../../src/crypto-providers/util'
import {NETWORKS} from '../../../src/constants'
import {CardanoEra} from '../../../src/basicTypes'
import {Errors} from '../../../src/errors'

// golden file tx_signed_with_sub_tx_out of cardano-cli (commit d9730d8)
const txWithSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498100018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381b00000da475d6a980021a00030d40178183a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400f6a100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd158403dde55a3a5b5619a2cda5da074df1bb27279d4f61fe91c5c6e91f7bac6a53857aadadf79a3559f7e0dce8420e8b53a9351ec1e2299b1bba362d941251577330af6'

const rewardAccount = Buffer.from(
  `e0${'ab'.repeat(28)}`,
  'hex',
) as InteropLib.RewardAccount
const accountBalanceInterval: InteropLib.AccountBalanceInterval = {
  rewardAccount,
  type: InteropLib.AccountBalanceIntervalType.EXACT,
  balance: BigInt(1) as InteropLib.Uint,
}

const witness = async (tx: InteropLib.Transaction) => {
  // the transport is not used: the provider rejects the transaction before it
  const cryptoProvider = await KeystoneCryptoProvider({} as never)
  return cryptoProvider.witnessTx(
    {
      signingMode: SigningMode.ORDINARY_TRANSACTION,
      tx,
      txBodyHashHex: getTxBodyHash(tx.body),
      hwSigningFileData: [],
      network: NETWORKS.TESTNET_PREPROD,
      era: CardanoEra.DIJKSTRA,
    },
    [],
  )
}

describe('Keystone: unsupported transaction fields', () => {
  const tx = InteropLib.decodeTx(Buffer.from(txWithSubTxCborHex, 'hex'))

  it('rejects sub-transactions', async () => {
    await assert.rejects(() => witness(tx), {
      message: Errors.KeystoneSubTransactionsUnsupported,
    })
  })

  const unsupportedFields: {
    testName: string
    fields: Partial<InteropLib.TransactionBody>
    message: Errors
  }[] = [
    {
      testName: 'direct deposits',
      fields: {
        directDeposits: [{rewardAccount, amount: BigInt(1) as InteropLib.Uint}],
      },
      message: Errors.KeystoneDirectDepositsUnsupported,
    },
    {
      testName: 'account balance intervals',
      fields: {accountBalanceIntervals: [accountBalanceInterval]},
      message: Errors.KeystoneAccountBalanceIntervalsUnsupported,
    },
    {
      testName: 'starting account balance intervals',
      fields: {startingAccountBalanceIntervals: [accountBalanceInterval]},
      message: Errors.KeystoneStartingAccountBalanceIntervalsUnsupported,
    },
  ]
  for (const {testName, fields, message} of unsupportedFields) {
    it(`rejects ${testName}`, async () => {
      const body = {...tx.body, subTransactions: undefined, ...fields}
      await assert.rejects(() => witness({...tx, body}), {message})
    })
  }
})
