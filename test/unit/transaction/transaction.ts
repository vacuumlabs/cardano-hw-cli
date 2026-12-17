/* eslint-disable max-len */
import assert from 'assert'
import * as InteropLib from 'cardano-hw-interop-lib'
import {containsVKeyWitnesses} from '../../../src/transaction/transaction'

// a transaction signed by cardano-cli, with the vkey witnesses as a set with the tag 258
const signedTxWithTaggedWitnessesCborHex =
  '84a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40021a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca100d901028182582048d968a47923d491cbba6548e61cc3e347e658d1818d7bea90cf7d04ca13dbd15840449d80212dc4f45426f668daefe5dc22f60ff15c74b7262ccaebd8fad59504e05e19b03616a3305dcb4d0e384385b8bf7da7d059bfa112ad899223c7d1c6d400f5f6'
// the same transaction without witnesses
const unsignedTxCborHex =
  '84a400d901028182582063e6a9a8e58e48cc025cae04daaed9d36fc7b70bc292721d9f5057ae37b2498101018182581d605ebab53d2d9785718cf4105fe7a9e5d6e271e6c4aa0ad934082c19381a004c4b40021a0001869f0ed90102818200581c944b17df58cf59ca727d08746addbc5cb55cd87151ba69decd35bbbca0f5f6'

// the same vkey witnesses without the tag 258
const signedTxCborHex = signedTxWithTaggedWitnessesCborHex.replace(
  'a100d9010281',
  'a10081',
)
// a Byron witness [public key, signature, chain code, attributes] in a set with the tag 258
const byronPublicKeyHex = '11'.repeat(32)
const byronSignatureHex = '22'.repeat(64)
const byronChainCodeHex = '33'.repeat(32)
const byronWitnessSetHex = `a102d9010281845820${byronPublicKeyHex}5840${byronSignatureHex}5820${byronChainCodeHex}41a0`
const signedByronTxCborHex = unsignedTxCborHex.replace(
  /a0f5f6$/,
  `${byronWitnessSetHex}f5f6`,
)

const containsVKeyWitnessesInHex = (cborHex: string): boolean =>
  containsVKeyWitnesses(InteropLib.decodeTx(Buffer.from(cborHex, 'hex')))

describe('containsVKeyWitnesses', () => {
  it('finds vkey witnesses in a set with the tag 258', () => {
    assert.strictEqual(
      containsVKeyWitnessesInHex(signedTxWithTaggedWitnessesCborHex),
      true,
    )
  })

  it('finds vkey witnesses without the tag 258', () => {
    assert.strictEqual(containsVKeyWitnessesInHex(signedTxCborHex), true)
  })

  it('finds Byron witnesses in a set with the tag 258', () => {
    assert.strictEqual(containsVKeyWitnessesInHex(signedByronTxCborHex), true)
  })

  it('finds no vkey witnesses in an empty witness set', () => {
    assert.strictEqual(containsVKeyWitnessesInHex(unsignedTxCborHex), false)
  })
})
