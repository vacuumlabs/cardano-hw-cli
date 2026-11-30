import assert from 'assert'
import {ready} from '@laceio/cardano/crypto'
import {
  deriveChildXpubNonHardened,
  nativeScriptHashHex,
  parseVkeyWitnesses,
} from '../../../src/crypto-providers/keystoneUtils'
import {NativeScript, NativeScriptType} from '../../../src/basicTypes'

const xPubKeyHex =
  '0d94fa4489745249e9cd999c907f2692e0e5c7ac868a960312ed5d480c59f2dc231adc1ee85703f714abe70c6d95f027e76ee947f361cbb72a155ac8cad6d23f'

describe('Keystone utils', () => {
  before(async () => {
    await ready()
  })

  describe('deriveChildXpubNonHardened', () => {
    it('derives child 0', () => {
      assert.strictEqual(
        deriveChildXpubNonHardened(xPubKeyHex, 0),
        'c1242a2973444b9799904d09c9eaa1653da6bc514f5b059f32374a3a897c50200537334bdea6ad4e882cb1425d26a6e5b3fe95aee32adfbca88750d6b8c4f457',
      )
    })
    it('rejects a hardened index', () => {
      assert.throws(
        () => deriveChildXpubNonHardened(xPubKeyHex, 0x80000000),
        /Invalid non-hardened derivation index/,
      )
    })
  })

  describe('parseVkeyWitnesses', () => {
    const pk1 = 'aa'.repeat(32)
    const sig1 = 'bb'.repeat(64)
    const pk2 = 'cc'.repeat(32)
    const sig2 = 'dd'.repeat(64)
    const expected = [
      {pubKey: pk1, witnessSignatureHex: sig1},
      {pubKey: pk2, witnessSignatureHex: sig2},
    ]
    const twoWitnesses = `82825820${pk1}5840${sig1}825820${pk2}5840${sig2}`

    it('reads vkey witnesses from a plain array', () => {
      assert.deepStrictEqual(
        parseVkeyWitnesses(`a100${twoWitnesses}`),
        expected,
      )
    })
    it('reads vkey witnesses from a tag 258 set', () => {
      assert.deepStrictEqual(
        parseVkeyWitnesses(`a100d90102${twoWitnesses}`),
        expected,
      )
    })
    it('ignores witness set keys it does not use (e.g. Plutus V4, key 8)', () => {
      assert.deepStrictEqual(
        parseVkeyWitnesses(
          `a20081825820${pk1}5840${sig1}08814f4e4d01000033222220051200120011`,
        ),
        [{pubKey: pk1, witnessSignatureHex: sig1}],
      )
    })
    it('returns an empty list when there are no vkey witnesses', () => {
      assert.deepStrictEqual(parseVkeyWitnesses('a10180'), [])
    })
  })

  describe('nativeScriptHashHex', () => {
    const keyHash = '14c16d7f43243bd81478e68b9db53a8528fd4fb1078d58d54a7f1124'
    const cases: [string, NativeScript, string][] = [
      [
        'pubkey',
        {
          type: NativeScriptType.PUBKEY,
          keyHash: '3a55d9f68255dfbefa1efd711f82d005fae1be2e145d616c90cf0fa9',
        },
        '855228f5ecececf9c85618007cc3c2e5bdf5e6d41ef8d6fa793fe0eb',
      ],
      [
        'all',
        {
          type: NativeScriptType.ALL,
          scripts: [{type: NativeScriptType.PUBKEY, keyHash}],
        },
        'b442025ae01ccb227ecbfc013d1c17eae7f8d04d366ffff5a091d03f',
      ],
      [
        'any',
        {
          type: NativeScriptType.ANY,
          scripts: [{type: NativeScriptType.PUBKEY, keyHash}],
        },
        '74c6eec4851daab6cc93283b06d73c7ce1eccc20f6f9bfdb715a05f3',
      ],
      [
        'nOfK',
        {
          type: NativeScriptType.N_OF_K,
          required: 1,
          scripts: [{type: NativeScriptType.PUBKEY, keyHash}],
        },
        'cea740b672a5a359030b0355098407368fb3d4fa1a7f46b4adb8e8f3',
      ],
      [
        'invalidBefore',
        {type: NativeScriptType.INVALID_BEFORE, slot: 100n},
        '15fa0f97f3fe447a10dfbbd71edae89fb15d2b1b80f805ffaace9a5b',
      ],
      [
        'invalidHereafter',
        {type: NativeScriptType.INVALID_HEREAFTER, slot: 200n},
        '81a8f494e6cfe6b2407c9f68beda19ac74193548ab7c9aa94fe935f6',
      ],
    ]
    it('uses the required count for N-of-K (2 of 3)', () => {
      assert.strictEqual(
        nativeScriptHashHex({
          type: NativeScriptType.N_OF_K,
          required: 2,
          scripts: [
            {
              type: NativeScriptType.PUBKEY,
              keyHash:
                '3a55d9f68255dfbefa1efd711f82d005fae1be2e145d616c90cf0fa9',
            },
            {type: NativeScriptType.PUBKEY, keyHash},
            {type: NativeScriptType.PUBKEY, keyHash: 'ab'.repeat(28)},
          ],
        }),
        '7a38d8276e1488b565e3d307a22ac2a8a7abd083bb968d4967cb56e3',
      )
    })
    const badKeyHashes: [string, string][] = [
      ['too short', 'abcd'],
      ['29 bytes', 'ab'.repeat(29)],
      ['not hex', 'zz'.repeat(28)],
    ]
    badKeyHashes.forEach(([name, badKeyHash]) =>
      it(`rejects a ${name} key hash`, () => {
        assert.throws(() =>
          nativeScriptHashHex({
            type: NativeScriptType.ALL,
            scripts: [{type: NativeScriptType.PUBKEY, keyHash: badKeyHash}],
          }),
        )
      }),
    )
    cases.forEach(([name, script, expected]) =>
      it(`hashes ${name}`, () => {
        assert.strictEqual(nativeScriptHashHex(script), expected)
      }),
    )
  })
})
