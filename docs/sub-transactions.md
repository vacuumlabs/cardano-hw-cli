# Sub-transactions and required top-level guards (CIP-118)

The Dijkstra era adds two body fields (CIP-118):

- **sub-transactions** (key `23`): each sub-transaction has its own body, witness set and auxiliary data. A batcher puts the sub-transactions of several parties into one top-level transaction, e.g. for an atomic swap. Each party signs only its own sub-transaction.
- **required top-level guards** (key `24`), only in a sub-transaction body: credentials, each with an optional datum, that the top-level transaction must have as guards (required signers). A transaction body with key `24` is invalid.

hw-cli supports them only with Ledger. Trezor and Keystone reject a transaction with sub-transactions, and they cannot sign a sub-transaction alone.

## Sign a sub-transaction alone

A party signs its sub-transaction alone, before the batcher puts it into the top-level transaction. The witness signs the sub-transaction ID, i.e. the hash of the sub-transaction body.

1. Build the sub-transaction with cardano-cli. hw-cli accepts only canonical CBOR, thus use `--out-canonical-cbor`. This option sorts the CBOR map keys in the canonical order (RFC 7049). Without it, e.g. a map of required top-level guards with key and script credentials is not canonical:

```
cardano-cli dijkstra sub-transaction build-raw \
--tx-in bc8bf52ea894fb8e442fe3eea628be87d0c9a37baef185b70eb00a5c8a849d3b#0 \
--tx-out $(cat payment.addr)+5000000 \
--out-canonical-cbor \
--out-file sub.unsigned
```

The file has the type `Unwitnessed SubTx DijkstraEra`.

2. Witness the sub-transaction with hw-cli. The command is the usual `transaction witness`: hw-cli knows from the file type that the file is a sub-transaction.

```
cardano-hw-cli transaction witness \
--tx-file sub.unsigned \
--hw-signing-file payment.hwsfile \
--change-output-key-file payment.hwsfile \
--change-output-key-file stake.hwsfile \
--mainnet \
--out-file sub.payment.witness
```

The witness file has the type `TxWitness DijkstraEra`.

3. Add the witnesses to the sub-transaction with cardano-cli:

```
cardano-cli dijkstra sub-transaction assemble \
--sub-tx-file sub.unsigned \
--witness-file sub.payment.witness \
--out-file sub.signed
```

The batcher then puts `sub.signed` into the top-level transaction with `cardano-cli dijkstra transaction build-raw --signed-sub-tx-file sub.signed`.

The sub-transaction body follows the rules of its signing mode (ordinary, multisig, Plutus or unrestricted), as a transaction body does. These rules are different from those of a transaction body:

- The pool signing modes (pool registration and pool retirement) are not allowed.
- Byron witnesses are not allowed: cardano-cli does not accept them for sub-transactions (`sub-transaction sign`, `witness` and `assemble`), thus you cannot add a Byron witness to the sub-transaction.
- The Ledger app must support sub-transactions.

`transaction validate` and `transaction transform` accept sub-transaction files, too.

## Witness a transaction with sub-transactions

A transaction with sub-transactions is witnessed as usual with `transaction witness`. The device shows the body of each sub-transaction and includes the whole sub-transaction in the transaction hash, but the device does not sign it: its witnesses are in its own witness set.

The signing mode of the top-level body does not apply to the sub-transaction bodies, and hw-cli decides the signing mode only from the top-level body. The device does not sign a sub-transaction body in the top-level transaction, so the signing files do not apply to it. hw-cli sends these elements of a sub-transaction body:

- inputs without a path;
- key credentials (in certificates, withdrawals, DReps, voters, pool retirements, guards and required top-level guards) as key hashes, also if a signing file matches the key. Script credentials are sent as script hashes;
- an output as an own output if a `--change-output-key-file` gives its address (as for change outputs), in all signing modes. An address with a script payment part is never an own output.

hw-cli rejects a transaction if a sub-transaction body contains a pool registration certificate.

The parser of hw-cli rejects a sub-transaction body with a fee, collateral fields or sub-transactions.

`transaction transform` does not change a nested sub-transaction, because it is already signed: an issue in a nested sub-transaction is unfixable. It does not transform a sub-transaction file with vkey witnesses either. Use `cardano-cli ... --out-canonical-cbor` for all transactions and sub-transactions instead.

## Required top-level guards

A required top-level guard of a sub-transaction alone is sent to the device as a path if a signing file matches its key hash, otherwise as a key hash or a script hash. A required top-level guard of a nested sub-transaction is always sent as a key hash or a script hash, and the device only shows it. The Ledger app must support required top-level guards.

## Limitations

- The Dijkstra body fields `20` (proposal procedures), `25`, `26` and `27` are not supported.
- `transaction transform` cannot recompute the script data hash of a sub-transaction with PlutusV4 scripts.
- The author of a sub-transaction must build it with `--out-canonical-cbor` if a hardware wallet will witness the top-level transaction that contains it. A signed sub-transaction cannot be changed. cardano-cli does not build a canonical top-level transaction that contains a non-canonical sub-transaction, and hw-cli rejects such a top-level transaction.
