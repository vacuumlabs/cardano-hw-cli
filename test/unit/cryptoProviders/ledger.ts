import assert from 'assert'
import {HARDENED_THRESHOLD} from '../../../src/constants'
import {ready} from '@laceio/cardano/crypto'
import {
  AddressType,
  BIP32Path,
  HumanAddress,
  NetworkIds,
  ProtocolMagics,
  XPubKeyCborHex,
} from '../../../src/basicTypes'
import {
  HwSigningData,
  HwSigningType,
} from '../../../src/command-parser/argTypes'
import {Errors} from '../../../src/errors'
import {
  classifyPath,
  getAddressAttributes,
  hwSigningFileToPubKeyHash,
  PathTypes,
} from '../../../src/crypto-providers/util'

describe('Test util', () => {
  describe('Classify path', () => {
    it('Byron wallet address path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([44 + HD, 1815 + HD, 0 + HD, 0, 0]),
        PathTypes.PATH_WALLET_SPENDING_KEY_BYRON,
      )

      assert.deepStrictEqual(
        classifyPath([44 + HD, 1815 + HD, 0 + HD, 0]),
        PathTypes.PATH_INVALID,
      )
    })

    it('Shelley wallet address path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 0 + HD, 1, 5]),
        PathTypes.PATH_WALLET_SPENDING_KEY_SHELLEY,
      )

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 0 + HD, 6, 0]),
        PathTypes.PATH_INVALID,
      )
    })

    it('Staking path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 1 + HD, 2, 0]),
        PathTypes.PATH_WALLET_STAKING_KEY,
      )
    })

    it('DRep path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 0 + HD, 3, 0]),
        PathTypes.PATH_DREP_KEY,
      )
    })

    it('Constitutional committee cold path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 0 + HD, 4, 0]),
        PathTypes.PATH_COMMITTEE_COLD_KEY,
      )
    })

    it('Constitutional committee hot path', () => {
      const HD = HARDENED_THRESHOLD

      assert.deepStrictEqual(
        classifyPath([1852 + HD, 1815 + HD, 0 + HD, 5, 0]),
        PathTypes.PATH_COMMITTEE_HOT_KEY,
      )
    })
  })

  describe('Gets correct address attributes', () => {
    it('Byron address', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          'Ae2tdPwUPEZELF6oijm8VFmhWpujnNzyG2zCf4RxfhmWqQKHo2drRD5Uhah' as HumanAddress,
        ),
        {
          addressType: AddressType.BYRON,
          networkId: NetworkIds.MAINNET,
          protocolMagic: ProtocolMagics.MAINNET,
        },
      )
    })

    it('Shelley address (testnet, payment key, staking key)', () => {
      assert.deepStrictEqual(
        // eslint-disable-next-line max-len
        getAddressAttributes(
          'addr_test1qpd9xypc9xnnstp2kas3r7mf7ylxn4sksfxxypvwgnc63vcayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq9nnhk4' as HumanAddress,
        ),
        {
          addressType: AddressType.BASE_PAYMENT_KEY_STAKE_KEY,
          networkId: NetworkIds.TESTNET,
          protocolMagic: ProtocolMagics.TESTNET_PREVIEW,
        },
      )
    })

    it('Shelley address (mainnet, payment script, staking script)', () => {
      assert.deepStrictEqual(
        // eslint-disable-next-line max-len
        getAddressAttributes(
          'addr1x96vdmkys5w64dkvjv5rkpkh837wrmxvyrm0n07mw9dqtu6jms758dkjge0fvyyuuadtvx47t6wpmz3unnn0lz36755qp6mwvr' as HumanAddress,
        ),
        {
          addressType: AddressType.BASE_PAYMENT_SCRIPT_STAKE_SCRIPT,
          networkId: NetworkIds.MAINNET,
          protocolMagic: ProtocolMagics.MAINNET,
        },
      )
    })

    it('Byron address (preprod magic)', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          'FHnt4NL7yPY11bNyD9pPZambmnAU8n6KZ3gJi74N6jpciyrAUJtMz2FK1hWZsSF' as HumanAddress,
        ),
        {
          addressType: AddressType.BYRON,
          networkId: NetworkIds.TESTNET,
          protocolMagic: ProtocolMagics.TESTNET_PREPROD,
        },
      )
    })

    it('Byron address (legacy testnet magic)', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          '2cWKMJemoBahoWrKpwj5HRnwJ1uKUEAZPbG6wmukjR1BEzGa5QmzbB2KcDro7EXiAdcJQ' as HumanAddress,
        ),
        {
          addressType: AddressType.BYRON,
          networkId: NetworkIds.TESTNET,
          protocolMagic: ProtocolMagics.TESTNET_LEGACY2,
        },
      )
    })

    it('Byron address (explicit mainnet magic attribute)', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          '2cWKMJemoBajEAabZj4VsrJ24oLkmmY6rFcdkHcVBVStm1AJ3S7N2d2yXq84nNB5zGEKq' as HumanAddress,
        ),
        {
          addressType: AddressType.BYRON,
          networkId: NetworkIds.MAINNET,
          protocolMagic: ProtocolMagics.MAINNET,
        },
      )
    })

    it('Shelley address (mainnet, enterprise key)', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          'addr1vxq0nckg3ekgzuqg7w5p9mvgnd9ym28qh5grlph8xd2z92su77c6m' as HumanAddress,
        ),
        {
          addressType: AddressType.ENTERPRISE_KEY,
          networkId: NetworkIds.MAINNET,
          protocolMagic: ProtocolMagics.MAINNET,
        },
      )
    })

    it('Shelley reward address (testnet)', () => {
      assert.deepStrictEqual(
        getAddressAttributes(
          'stake_test1up0umv478zejdvynrddaddjzcztnmm2phsqs77cghyuah6qnjw5hh' as HumanAddress,
        ),
        {
          addressType: AddressType.REWARD_KEY,
          networkId: NetworkIds.TESTNET,
          protocolMagic: ProtocolMagics.TESTNET_PREVIEW,
        },
      )
    })

    const invalidAddresses: [string, string][] = [
      ['empty string', ''],
      ['garbage', 'not-an-address'],
      [
        'bad bech32 checksum',
        'addr_test1qpd9xypc9xnnstp2kas3r7mf7ylxn4sksfxxypvwgnc63vcayfawlf9hwv2fzuygt2km5v92kvf8e3s3mk7ynxw77cwq9nnhk5',
      ],
    ]
    invalidAddresses.forEach(([name, address]) =>
      it(`Rejects invalid address (${name})`, () => {
        assert.throws(() => getAddressAttributes(address as HumanAddress), {
          message: Errors.InvalidAddressError,
        })
      }),
    )
  })

  describe('Public key hash of a signing file', () => {
    before(async () => {
      await ready()
    })

    it('Hashes the public key', () => {
      const HD = HARDENED_THRESHOLD
      const signingFile: HwSigningData = {
        type: HwSigningType.Payment,
        path: [1852 + HD, 1815 + HD, 0 + HD, 0, 0] as BIP32Path,
        cborXPubKeyHex:
          '58400d94fa4489745249e9cd999c907f2692e0e5c7ac868a960312ed5d480c59f2dc231adc1ee85703f714abe70c6d95f027e76ee947f361cbb72a155ac8cad6d23f' as XPubKeyCborHex,
      }
      assert.strictEqual(
        hwSigningFileToPubKeyHash(signingFile).toString('hex'),
        'dc0b21682c420507046b81d94fc72b756350b1682ba8020c5b5c5fa3',
      )
    })
  })

  it('Classify script payment path', () => {
    const HD = HARDENED_THRESHOLD

    assert.deepStrictEqual(
      classifyPath([1854 + HD, 1815 + HD, 0 + HD, 0, 5]),
      PathTypes.PATH_WALLET_SPENDING_KEY_MULTISIG,
    )

    assert.deepStrictEqual(
      classifyPath([1854 + HD, 1815 + HD, 0 + HD, 1, 0]),
      PathTypes.PATH_INVALID,
    )

    assert.deepStrictEqual(
      classifyPath([1854 + HD, 1815 + HD, 0 + HD, 3, 0]),
      PathTypes.PATH_INVALID,
    )
  })

  it('Classify script staking path', () => {
    const HD = HARDENED_THRESHOLD

    assert.deepStrictEqual(
      classifyPath([1854 + HD, 1815 + HD, 1 + HD, 2, 0]),
      PathTypes.PATH_WALLET_STAKING_KEY_MULTISIG,
    )

    assert.deepStrictEqual(
      classifyPath([1854 + HD, 1815 + HD, 1 + HD, 2, 1]),
      PathTypes.PATH_WALLET_STAKING_KEY_MULTISIG,
    )
  })

  it('Classify mint path', () => {
    const HD = HARDENED_THRESHOLD

    assert.deepStrictEqual(
      classifyPath([1855 + HD, 1815 + HD, 1 + HD]),
      PathTypes.PATH_WALLET_MINTING_KEY,
    )

    assert.deepStrictEqual(
      classifyPath([1855 + HD, 1815 + HD, 0 + HD, 0, 0]),
      PathTypes.PATH_INVALID,
    )

    assert.deepStrictEqual(
      classifyPath([1855 + HD, 1815 + HD, 0 + HD, 2, 0]),
      PathTypes.PATH_INVALID,
    )
  })
})
