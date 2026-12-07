# Cardano HW cli tool

Cardano HW CLI tool for signing transaction

The command-line interface is based on the official [Cardano-CLI tool](https://docs.cardano.org/projects/cardano-node/en/latest/reference/cardano-node-cli-reference.html).

The tool supports:
- [Trezor](https://trezor.io/)
- [Ledger](https://www.ledger.com/)
- [Keystone](https://keyst.one/) - NOTE: support for Keystone is developed and maintained by the Keystone team

# Installation
Check:
- releases https://github.com/vacuumlabs/cardano-hw-cli/releases
- installation instructions https://github.com/vacuumlabs/cardano-hw-cli/blob/develop/docs/installation.md

# Usage
For running commands with ledger, you might need to use `sudo`

## Generate public verification key and hardware wallet signing file
```
cardano-hw-cli address key-gen
--path PATH                     Derivation path to the key we want to sign with.
--verification-key-file FILE    Output filepath of the verification key.
--hw-signing-file FILE          Output filepath of the hardware wallet signing file.
--derivation-type TYPE          Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
```
Arguments can be specified multiple times for bulk export.

## Generate public verification key
```
cardano-hw-cli key verification-key
--hw-signing-file FILE          Input filepath of the hardware wallet signing file.
--verification-key-file FILE    Output filepath of the verification key.
```

## Witness transaction
```
cardano-hw-cli transaction witness
--tx-file FILE                         Input filepath of the tx. Use --cddl-format when building transactions with cardano-cli.
--hw-signing-file FILE                 Input filepath of the hardware wallet signing file (one or more files can be specified).
--change-output-key-file FILE          Input filepath of the hardware wallet signing file (so hw cli can match the keys of the change address, if present, and let the device hide it).
--mainnet | --testnet-magic NATURAL    Use the mainnet magic id or specify testnet magic id.
--out-file FILE                        Output filepath of the witness (one or more witness files can be specified).
--derivation-type TYPE                 Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
--allow-unrestricted-mode              Permit unrestricted signing mode (Ledger app v8 + expert mode) and silently ignore specific unfixable CIP-21 issues (pool-registration combination rules and certain voting-procedure rules). Default: false.
```
The tx file can also be a sub-transaction file of cardano-cli (CIP-118, Ledger only), see [sub-transactions](docs/sub-transactions.md).

## Validate transaction
Verifies whether the tx file complies with [restrictions](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0021/README.md) imposed by hardware wallets.
```
cardano-hw-cli transaction validate
--tx-file FILE                         Input filepath of the tx. Use --cddl-format when building transactions with cardano-cli.
--allow-unrestricted-mode              Silently ignore specific unfixable CIP-21 issues (pool-registration combination rules and certain voting-procedure rules); exit code 0 if no other issues remain.
```
Exit code meaning:
- `0` transaction complies with all restrictions, or only has permitted unfixable issues silenced by `--allow-unrestricted-mode`
- `1` an error occurred (e.g. the transaction could not be parsed)
- `2` transaction contains validation issues that cannot be fixed automatically (e.g. too many tx inputs)
- `3` transaction contains validation issues that can be fixed by running `transaction transform` (e.g. non-canonical CBOR)

## Transform transaction
Tries to non-destructively transform the tx file, so that it complies with [restrictions](https://github.com/cardano-foundation/CIPs/blob/master/CIP-0021/README.md) imposed by hardware wallets.
```
cardano-hw-cli transaction transform
--tx-file FILE                         Input filepath of the tx. Use --cddl-format when building transactions with cardano-cli.
--out-file FILE                        Output filepath of the tx.
--protocol-params-file FILE            (optional) Path to a protocol parameters JSON file (from `cardano-cli query protocol-parameters`). Required for transactions with Plutus scripts so that the script integrity hash can be recomputed correctly.
--used-cost-model-languages LANGUAGE   (optional) Plutus language versions used in the transaction (e.g. `PlutusV1`, `PlutusV2`, `PlutusV3`). Can be specified multiple times. Required for reference-script-only transactions where language versions cannot be inferred from the witness set.
--allow-unrestricted-mode              Silently ignore specific unfixable CIP-21 issues (pool-registration combination rules and certain voting-procedure rules).
```

## Show address on device
```
cardano-hw-cli address show
--payment-path PAYMENTPATH    Payment derivation path.
--staking-path STAKINGPATH    Stake derivation path.
--address-file ADDRESS        Input filepath of the address.
--derivation-type TYPE        Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
```

## Issue operational certificate
```
cardano-hw-cli node issue-op-cert
--kes-verification-key-file FILE                     Input filepath of the file with KES vkey.
--operational-certificate-issue-counter-file FILE    Input filepath of the file with certificate counter.
--kes-period UINT64                                  Kes period for the certificate.
--out-file FILE                                      Output filepath for node certificate.
--hw-signing-file FILE                               Input filepath of the hardware wallet signing file.
```

## CIP36 registration
```
cardano-hw-cli vote registration-metadata
--mainnet | --testnet-magic NATURAL    Use the mainnet magic id or specify testnet magic id.
--vote-public-key-jcli FILE            Input filepath to vote public key in ed25519extended format (one or more keys can be provided).
--vote-public-key-string BECH32STRING  Bech32-encoded vote public key (one or more keys can be provided).
--vote-public-key-hwsfile FILE         Input filepath to vote public key in hw-signing-file format (one or more keys can be provided).
--vote-public-key-file FILE            Input filepath to vote public key in cardano-cli file format (one or more keys can be provided).
--vote-weight WEIGHT                   Voting power weight assigned to vote public key.
--stake-signing-key FILE               Input filepath of the hardware wallet stake signing file, which will be used to to sign the registration.
--payment-address PAYMENTADDRESS       Address which will receive voting rewards.
--nonce NONCE                          Current slot number.
--voting-purpose VOTINGPURPOSE         Voting purpose (optional)
--payment-address-signing-key FILE     Input filepath of the payment address signing files.
--metadata-cbor-out-file FILE          Output filepath of metadata cbor.
--derivation-type TYPE                 Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
```

see [registration example](docs/cip36-registration-example.md)

## Message signing
```
--message MESSAGE_ASCII | --message-hex MESSAGE_HEX   Message to sign.
--signing-path-hwsfile FILE                           Input filepath of the hardware wallet signing file describing the key to be used to sign the message.
--hashed                                              If present, the message will be hashed; otherwise it will not be hashed.
--prefer-hex                                          If present, the message will be shown in hex even if it is valid ASCII.
--address ADDRESS                                     Address for the COSE header (if not given, signing key hash is used).
--address-hwsfile FILE                                Input filepath of an address hardware wallet signing file.
--out-file FILE                                       Output filepath.
--derivation-type TYPE                                Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
```

see [message signing example](docs/message-signing.md)

## Policy id generation
```
cardano-hw-cli transaction policyid
--script-file             Path to a native script file
--hw-signing-file         Input filepath of the hardware wallet signing file
--derivation-type TYPE    Derivation type - currently applies only to Trezor. Options: LEDGER, ICARUS or ICARUS_TREZOR (default).
```

see [Policy id](docs/token-minting.md#policy-id)

## Check app version
```
cardano-hw-cli version
```

## Check device version
```
cardano-hw-cli device version
```

# Examples/Guides
- [Basic transaction](docs/transaction-example.md)
- [Stake delegation](docs/delegation-example.md)
- [Catalyst/CIP36 registration](docs/cip36-registration-example.md)
- [Stake pool registration](docs/pool-registration.md)
- [Token minting](docs/token-minting.md)
- [Multisig transactions](docs/multisig-transactions.md)
- [Plutus transactions](docs/plutus-transactions.md)
- [Sub-transactions and required top-level guards (CIP-118)](docs/sub-transactions.md)
- [Public keys bulk export](docs/public-keys-bulk-export-example.md)

# Running from source
Install node version v20 (LTS)
```
nvm i 20
```

Install yarn:
```
npm install -g yarn
```

Install dependencies:
```
yarn install
```

Run unit test
```
yarn test-unit
```

Run Ledger integration tests (device with the `abandon ... about` test mnemonic, Cardano app open; `-speculos` for Speculos on port 9999)
```
yarn test-integration-ledger
yarn test-integration-ledger-speculos
```

Run application with
```
yarn dev ...
```

# Building from source

__NOTE: The pre-compiled `HID.node` binaries in `build/dependencies/` must match the target Node version and architecture. After updating Node, these may need to be rebuilt for each target platform.__

macOS `.tar.gz` artifacts must be built **on macOS** (`yarn build-macos-all` or `yarn build-macos-arm64`). CI builds the **native** architecture only (arm64 on Apple Silicon runners). Build `yarn build-macos-x64` on an Intel Mac for the x64 tarball. `pkg` ad-hoc signs the main executable; the build scripts sign `HID.node` separately. Linux cross-compiled macOS pkg binaries fail at runtime (`UNEXPECTED-20`). Do not re-sign release binaries with `codesign --deep` — it corrupts the embedded pkg snapshot.

Install node version v20 (LTS)
```
nvm i 20
```

Install yarn:
```
npm install -g yarn
```

To build all artifacts for each OS run:
```
yarn build
```

`yarn build` does not produce the linux-arm64 tarball. Build that with `yarn build-linux-tar-arm64` on Linux arm64. CI does this in `build_and_test_linux_arm64` and runs the resulting binary.

To target specific artifact, run one of following commands:
```
yarn build-linux-deb
yarn build-linux-tar
yarn build-linux-tar-arm64
yarn build-windows
yarn build-macos-all
yarn build-macos-x64
yarn build-macos-arm64
```
