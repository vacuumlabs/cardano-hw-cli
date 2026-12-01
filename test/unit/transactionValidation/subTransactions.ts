/* eslint-disable max-len */
import assert from 'assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  transformTx,
  validateTx,
  validateTxBeforeWitnessing,
} from '../../../src/transaction/transactionValidation'
import {subTxEnvelopeTypes, txEnvelopeTypes} from '../../../src/constants'
import {CborHex, CardanoEra} from '../../../src/basicTypes'
import {Errors, ExitCode} from '../../../src/errors'
import {CommandType} from '../../../src/command-parser/argTypes'

// golden files of cardano-cli (commit d9730d8, test/cardano-cli-golden/files/golden/dijkstra/transaction/sub-transaction/)
const unwitnessedSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f6'
const witnessedSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400f6'
// a transaction with witnessedSubTxCborHex as a nested sub-transaction
const txWithSubTxCborHex =
  '83a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498100018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381b00000da475d6a980021a00030d40178183a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40031a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400f6a100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd158403dde55a3a5b5619a2cda5da074df1bb27279d4f61fe91c5c6e91f7bac6a53857aadadf79a3559f7e0dce8420e8b53a9351ec1e2299b1bba362d941251577330af6'

// the inputs of a sub-transaction as an indefinite-length array (a fixable issue)
const subTxInput =
  '825820' +
  '63e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b24981' +
  '01'
const withIndefiniteInputs = (cborHex: string): string =>
  cborHex.replace(`d9010281${subTxInput}`, `d901029f${subTxInput}ff`)

const UNWITNESSED_SUB_TX = 'Unwitnessed SubTx DijkstraEra'
const WITNESSED_SUB_TX = 'Witnessed SubTx DijkstraEra'

const subTxFileData = (cborHex: string, envelopeType: string) => ({
  cborHex: cborHex as CborHex,
  envelopeType,
  description: '',
  era: CardanoEra.DIJKSTRA,
})

describe('Sub-transactions', () => {
  describe('Envelope types', () => {
    it('recognizes the cardano-cli sub-transaction envelope types', () => {
      assert.ok(subTxEnvelopeTypes.includes(UNWITNESSED_SUB_TX))
      assert.ok(subTxEnvelopeTypes.includes(WITNESSED_SUB_TX))
      assert.ok(txEnvelopeTypes.includes(UNWITNESSED_SUB_TX))
      assert.ok(txEnvelopeTypes.includes(WITNESSED_SUB_TX))
      assert.ok(!subTxEnvelopeTypes.includes('Unwitnessed Tx DijkstraEra'))
      assert.ok(!subTxEnvelopeTypes.includes('toString'))
    })
  })

  describe('validateTx', () => {
    it('validates an unwitnessed sub-transaction file', () => {
      assert.strictEqual(
        validateTx({
          command: CommandType.VALIDATE_TRANSACTION,
          txFileData: subTxFileData(
            unwitnessedSubTxCborHex,
            UNWITNESSED_SUB_TX,
          ),
        }),
        ExitCode.Success,
      )
    })

    it('validates a witnessed sub-transaction file', () => {
      assert.strictEqual(
        validateTx({
          command: CommandType.VALIDATE_TRANSACTION,
          txFileData: subTxFileData(witnessedSubTxCborHex, WITNESSED_SUB_TX),
        }),
        ExitCode.Success,
      )
    })

    it('reports fixable issues of a sub-transaction', () => {
      assert.strictEqual(
        validateTx({
          command: CommandType.VALIDATE_TRANSACTION,
          txFileData: subTxFileData(
            withIndefiniteInputs(unwitnessedSubTxCborHex),
            UNWITNESSED_SUB_TX,
          ),
        }),
        ExitCode.FixableValidationErrorsFound,
      )
    })

    it('validates a transaction with a nested sub-transaction', () => {
      assert.strictEqual(
        validateTx({
          command: CommandType.VALIDATE_TRANSACTION,
          txFileData: subTxFileData(txWithSubTxCborHex, 'Tx DijkstraEra'),
        }),
        ExitCode.Success,
      )
    })
  })

  describe('validateTxBeforeWitnessing', () => {
    it('accepts a canonical sub-transaction', () => {
      validateTxBeforeWitnessing(unwitnessedSubTxCborHex as CborHex, {
        isSubTx: true,
      })
    })

    it('rejects a sub-transaction with fixable issues', () => {
      assert.throws(
        () =>
          validateTxBeforeWitnessing(
            withIndefiniteInputs(unwitnessedSubTxCborHex) as CborHex,
            {isSubTx: true},
          ),
        {message: Errors.TxContainsFixableErrors},
      )
    })
  })

  describe('transformTx', () => {
    let outDir: string
    before(() => {
      outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hw-cli-sub-tx-'))
    })
    after(() => {
      fs.rmSync(outDir, {recursive: true, force: true})
    })

    it('transforms a sub-transaction file and keeps its envelope type', () => {
      const outFile = path.join(outDir, 'sub.transformed')
      transformTx({
        command: CommandType.TRANSFORM_TRANSACTION,
        txFileData: subTxFileData(
          withIndefiniteInputs(unwitnessedSubTxCborHex),
          UNWITNESSED_SUB_TX,
        ),
        outFile,
      })
      const written = JSON.parse(fs.readFileSync(outFile, 'utf8'))
      assert.strictEqual(written.type, UNWITNESSED_SUB_TX)
      assert.strictEqual(written.cborHex, unwitnessedSubTxCborHex)
    })

    it('refuses to transform a witnessed sub-transaction with fixable issues', () => {
      assert.throws(
        () =>
          transformTx({
            command: CommandType.TRANSFORM_TRANSACTION,
            txFileData: subTxFileData(
              withIndefiniteInputs(witnessedSubTxCborHex),
              WITNESSED_SUB_TX,
            ),
            outFile: path.join(outDir, 'unused'),
          }),
        {message: Errors.CannotTransformSignedTx},
      )
    })

    it('keeps a nested sub-transaction as it is', () => {
      const outFile = path.join(outDir, 'tx.transformed')
      transformTx({
        command: CommandType.TRANSFORM_TRANSACTION,
        txFileData: subTxFileData(txWithSubTxCborHex, 'Tx DijkstraEra'),
        outFile,
      })
      const written = JSON.parse(fs.readFileSync(outFile, 'utf8'))
      assert.strictEqual(written.cborHex, txWithSubTxCborHex)
    })
  })
})
