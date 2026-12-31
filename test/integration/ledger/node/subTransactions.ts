/* eslint-disable max-len */
import assert from 'assert'
import {decodeSubTx, decodeTx} from 'cardano-hw-interop-lib'
import {LedgerCryptoProvider} from '../../../../src/crypto-providers/ledgerCryptoProvider'
import {NETWORKS} from '../../../../src/constants'
import {
  determineSigningMode,
  determineSubTxSigningMode,
  getSubTxBodyHash,
  getTxBodyHash,
} from '../../../../src/crypto-providers/util'
import {validateWitnessing} from '../../../../src/crypto-providers/witnessingValidation'
import {validateTxBeforeWitnessing} from '../../../../src/transaction/transactionValidation'
import {BIP32Path, CardanoEra, CborHex} from '../../../../src/basicTypes'
import {CryptoProvider} from '../../../../src/crypto-providers/cryptoProvider'
import {HwSigningData} from '../../../../src/command-parser/argTypes'
import {TxWitnesses} from '../../../../src/transaction/txTypes'

import {signingFiles} from './signingFiles'
import {getTransport} from './speculos'

// Sub-transactions and required top-level guards (CIP-118).
//
// The transactions come from the golden files of the cardano-cli repository (commit d9730d8,
// test/cardano-cli-golden/files/golden/dijkstra/transaction/sub-transaction/): the top-level body
// of tx_signed_with_sub_tx_out and the sub-transaction unsigned_out. Some of them were changed
// with cardano-hw-interop-lib (as described at each transaction); all of them are canonical.

// the signing files of signingFiles.ts, as hw-cli parses them
type SigningFile = (typeof signingFiles)[keyof typeof signingFiles]

type SubTxTestCase = {
  cborHex: string
  hwSigningFiles: SigningFile[]
  changeOutputFiles?: SigningFile[]
  network: string
  witnesses: TxWitnesses
}

const transactions: {[name: string]: SubTxTestCase} = {
  // tx_signed_with_sub_tx_out without its witnesses; the nested sub-transaction is unsigned_out
  // with an own output (enterprise address of payment0) before its output
  nestedSubTx_ownOutput: {
    cborHex:
      '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498100018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381b00000da475d6a980021a00030d40178183a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018282581d6014c16d7f43243bd81478e68b9db53a8528fd4fb1078d58d54a7f11241a004c4b4082581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6a0f6',
    hwSigningFiles: [signingFiles.payment0],
    changeOutputFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '60fd620722f1e79c0f6356ce7862434f24789b218d6679338c22c47b2a53a3b632ac60df4a1fb96fcedead915f02a636ef76d60905d8fc581e29ad2e980de709',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },

  nestedSubTxs_taggedAndUntagged: {
    cborHex:
      '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498100018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381b00000da475d6a980021a00030d40178383a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f683a4008182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498102018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0e818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f683a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498103018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6a0f6',
    hwSigningFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '00f9cfcbeff4c8be53e4c5354934dac829d468eb4f65ee33878fee7c6aab937590490e8f9237cb005e73f42ed9e2b2984d0f6c87f022e658a4e8c5ba10e31e08',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },

  // some of the accounts are the one of stake0
  directDepositsAndAccountBalanceIntervals: {
    cborHex:
      '83a700d9010281825820b84a0f15c218b0ec4cbdc0537a85d121620f1fd5a1ab69ad8cf80b6a2f54ac2500018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e10002182a030a1819a1581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1903e8181aa4581de014c16d7f43243bd81478e68b9db53a8528fd4fb1078d58d54a7f112400581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c821a004c4b40f6581de0f61c42cbf7c8c53af3f520508212ad3e72f674f957fe23ff0acb497382f61a00989680581df064640ec9c01e445fb8ba49897c42bdd7e86729f1bf2551e42765e73c821a004c4b401a00989680181ba2581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1a006acfc0581df064640ec9c01e445fb8ba49897c42bdd7e86729f1bf2551e42765e73c82011b000000012a05f200a0f6',
    hwSigningFiles: [signingFiles.stake0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              '66610efd336e1137c525937b76511fbcf2a0e6bcf0d340a67bcb39bc870d85e8',
              'hex',
            ),
            Buffer.from(
              'c24a2f0ab02e9179c133e6e40c83d201efc794c0e37a7f1bb08d4285f6f761e956ec2f111e6910d3e4737df22fca7d01a422a0d723b7bfe3ec41c08e2923bf06',
              'hex',
            ),
          ],
          path: signingFiles.stake0.path as BIP32Path,
        },
      ],
    },
  },

  nestedSubTx_directDeposits: {
    cborHex:
      '83a400d90102818258203b40265111d8bb3c3c608d95b3a0bf83461ace32d79336579a1939b3aad1c0b700018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e10002182a178183a300d9010281825820b84a0f15c218b0ec4cbdc0537a85d121620f1fd5a1ab69ad8cf80b6a2f54ac2500018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e1001819a3581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1903e8581de0f61c42cbf7c8c53af3f520508212ad3e72f674f957fe23ff0acb497300581df064640ec9c01e445fb8ba49897c42bdd7e86729f1bf2551e42765e73c1b000000012a05f200a0f6a0f6',
    hwSigningFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '376fcb986fb7dee1e521955b802ae1e82939dc9d84311fb636a5aa87f433f33cfd63e2d813c4ae6f01b5d69fdb8e4dee7dd7f7ceac4264014389e28456dfb60f',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },

  nestedSubTx_accountBalanceIntervals: {
    cborHex:
      '83a600d90102818258203b40265111d8bb3c3c608d95b3a0bf83461ace32d79336579a1939b3aad1c0b700018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e10002182a178183a300d9010281825820b84a0f15c218b0ec4cbdc0537a85d121620f1fd5a1ab69ad8cf80b6a2f54ac2500018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e100181aa4581de014c16d7f43243bd81478e68b9db53a8528fd4fb1078d58d54a7f112400581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c821a004c4b40f6581de0f61c42cbf7c8c53af3f520508212ad3e72f674f957fe23ff0acb497382f61a00989680581df064640ec9c01e445fb8ba49897c42bdd7e86729f1bf2551e42765e73c821a004c4b401a00989680a0f6181aa1581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c8201f6181ba1581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1a006acfc0a0f6',
    hwSigningFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '12d7d4865abf8de7e949a987420d6f4a4eaf0a8a6fc1f368a8653cdd4458976404a1dfe4ec65fdf265f8b4b1e735d02e0ab35ce1126812044f85227331884d09',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },
}

const subTransactions: {[name: string]: SubTxTestCase} = {
  // unsigned_out as it is (sub-transaction ID 1c05fde8557331bac214521ace4e05bc8b2195acf33a050dfd5f11d3f943ecf8)
  subTxAlone: {
    cborHex:
      '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6',
    hwSigningFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              'ee9aaeebe59efc15c46c8bc551c2732219647a47740a21caae176fd138428d8e5d9493d7ae853382a7fc8ff4dcd556d997ea753afc0c13439457645256c88300',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },

  // unsigned_out with the required top-level guards {stake0 key hash: nil, script hash: 42}
  subTxAlone_requiredTopLevelGuards: {
    cborHex:
      '83a500d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbc1818a28200581c1d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61cf68201581c0241f2d196f52a92fbd2183d03b370c30b6960cfdeae364ffabac889182aa0f6',
    hwSigningFiles: [signingFiles.payment0, signingFiles.stake0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              'a2b31b9e7ef2e2bc984108eba13966a0046e650e3841249f9ea4919bb804b3602bc59e4c5534e7ad51337a3616aefc3a8c8bca0b3a724664490f19f264079f06',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
        {
          key: 0,
          data: [
            Buffer.from(
              '66610efd336e1137c525937b76511fbcf2a0e6bcf0d340a67bcb39bc870d85e8',
              'hex',
            ),
            Buffer.from(
              'd034b2f2064c53fb896a0e64c9139e84a3c2424a211a9b8c1b75b029aa1f23ea403ac50ee501a7beadc0ac544e641dec916b645c8d2b60c5230fc2bd6caf8f0b',
              'hex',
            ),
          ],
          path: signingFiles.stake0.path as BIP32Path,
        },
      ],
    },
  },

  subTxAlone_multisig: {
    cborHex:
      '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6',
    hwSigningFiles: [signingFiles.multisigPayment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              '0fa60d5831ee0be1f221ff93ba0a4fdeca5a5866e47569607b04e287fc9b5ec0',
              'hex',
            ),
            Buffer.from(
              'b3fd203cf05e340c1b0449180c94348322c8d8b57979438698799f3b8c5abdd16f77189e105835f5a1da16af14aaef0e8d4fc4501688e6fbb2af734dbfcbef09',
              'hex',
            ),
          ],
          path: signingFiles.multisigPayment0.path as BIP32Path,
        },
      ],
    },
  },

  subTxAlone_plutus: {
    cborHex:
      '83a600d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f05a1581df0bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb000b5820aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6',
    hwSigningFiles: [signingFiles.payment0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '11c9225059fa22e64fb01439b65a5d907e6a176d617fc4c5d380952c208bbbcf0756e59ea720f7cb8b46dced43b5c7103179e7f300ae606ad6293c8e2ce67706',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
      ],
    },
  },

  // direct deposits to the account of stake0, a third-party account and a script account
  subTxAlone_directDeposits: {
    cborHex:
      '83a300d9010281825820b84a0f15c218b0ec4cbdc0537a85d121620f1fd5a1ab69ad8cf80b6a2f54ac2500018182581d60b8d52f1454659780800370a190884c38b8583c46a92d8b0f9857bd101a05f5e1001819a3581de01d227aefa4b773149170885aadba30aab3127cc611ddbc4999def61c1903e8581de0f61c42cbf7c8c53af3f520508212ad3e72f674f957fe23ff0acb497300581df064640ec9c01e445fb8ba49897c42bdd7e86729f1bf2551e42765e73c1b000000012a05f200a0f6',
    hwSigningFiles: [signingFiles.payment0, signingFiles.stake0],
    network: 'TESTNET_PREPROD',
    witnesses: {
      byronWitnesses: [],
      shelleyWitnesses: [
        {
          key: 0,
          data: [
            Buffer.from(
              'cd2b047d1a803eee059769cffb3dfd0a4b9327e55bc78aa962d9bd4f720db0b2',
              'hex',
            ),
            Buffer.from(
              '25c437962aeecad8f7a28d6247011aa586f906839668eb1a075dc0714345e73cbf60d94fb5bf971c99ec9a8fe3f917f6fbaf6da5e5030962c53530845155ed07',
              'hex',
            ),
          ],
          path: signingFiles.payment0.path as BIP32Path,
        },
        {
          key: 0,
          data: [
            Buffer.from(
              '66610efd336e1137c525937b76511fbcf2a0e6bcf0d340a67bcb39bc870d85e8',
              'hex',
            ),
            Buffer.from(
              'd923d1dc55c090ec4eddd07838ff450e62322e4659df0ab68ff9540f032cd963372ea0ac3b9717d9d0fd655268f4c3954e9fa3e8154df56c8b373b906bd5f003',
              'hex',
            ),
          ],
          path: signingFiles.stake0.path as BIP32Path,
        },
      ],
    },
  },
}

async function testTxWitnessing(
  cryptoProvider: CryptoProvider,
  transaction: SubTxTestCase,
) {
  const hwSigningFiles = transaction.hwSigningFiles as HwSigningData[]
  validateTxBeforeWitnessing(transaction.cborHex as CborHex)
  const tx = decodeTx(Buffer.from(transaction.cborHex, 'hex'))
  const signingParameters = {
    signingMode: determineSigningMode(tx.body, hwSigningFiles),
    tx,
    txBodyHashHex: getTxBodyHash(tx.body),
    hwSigningFileData: hwSigningFiles,
    network: NETWORKS[transaction.network],
    era: CardanoEra.DIJKSTRA,
  }
  validateWitnessing(signingParameters)
  const witnesses = await cryptoProvider.witnessTx(
    signingParameters,
    (transaction.changeOutputFiles || []) as HwSigningData[],
  )
  assert.deepStrictEqual(witnesses, transaction.witnesses)
}

async function testSubTxWitnessing(
  cryptoProvider: CryptoProvider,
  transaction: SubTxTestCase,
) {
  const hwSigningFiles = transaction.hwSigningFiles as HwSigningData[]
  validateTxBeforeWitnessing(transaction.cborHex as CborHex, {isSubTx: true})
  const subTx = decodeSubTx(Buffer.from(transaction.cborHex, 'hex'))
  const signingParameters = {
    signingMode: determineSubTxSigningMode(subTx.body, hwSigningFiles),
    subTx,
    subTxIdHex: getSubTxBodyHash(subTx.body),
    hwSigningFileData: hwSigningFiles,
    network: NETWORKS[transaction.network],
    era: CardanoEra.DIJKSTRA,
  }
  validateWitnessing(signingParameters)
  const witnesses = await cryptoProvider.witnessSubTx(
    signingParameters,
    (transaction.changeOutputFiles || []) as HwSigningData[],
  )
  assert.deepStrictEqual(witnesses, transaction.witnesses)
}

describe('Ledger tx witnessing: sub-transactions (CIP-118)', () => {
  let cryptoProvider: CryptoProvider
  // eslint-disable-next-line prefer-arrow-callback
  before(async function () {
    this.timeout(10000)
    cryptoProvider = await LedgerCryptoProvider(await getTransport())
  })

  Object.entries(transactions).forEach(([name, tx]) =>
    it(`Should witness tx ${name}`, () =>
      testTxWitnessing(cryptoProvider, tx)).timeout(100000),
  )
  Object.entries(subTransactions).forEach(([name, subTx]) =>
    it(`Should witness sub-transaction ${name}`, () =>
      testSubTxWitnessing(cryptoProvider, subTx)).timeout(100000),
  )
})
