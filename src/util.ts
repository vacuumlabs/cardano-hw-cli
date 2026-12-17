import {Encoder} from 'cbor'

const cbor = require('cbor')

// we use cardano-hw-interop-lib for transaction decoding & encoding
// these functions should be used only for the other simple stuff (eg. keys, ...)
export const decodeCbor = cbor.decode

export const encodeCbor = (value: unknown) => {
  const enc = new Encoder({collapseBigIntegers: true})
  enc.pushAny(value)
  return enc.read()
}

// The value of a tagged CBOR item, or undefined if the item does not have the tag. The item can
// come from another copy of the CBOR lib (the one of cardano-hw-interop-lib), so it is detected
// by its shape, not by its class.
export const untag = (item: unknown, tag: number): unknown =>
  typeof item === 'object' &&
  item !== null &&
  'tag' in item &&
  Number(item.tag) === tag &&
  'value' in item
    ? item.value
    : undefined

// A set can have the tag 258 (optional since Conway).
export const untagSet = <T>(item: T): T => (untag(item, 258) ?? item) as T

export const partition = <T>(
  array: T[],
  predicate: (t: T) => boolean,
): [T[], T[]] => [array.filter(predicate), array.filter((t) => !predicate(t))]

export const invertObject = (obj: {
  [key: string]: string
}): {[key: string]: string} =>
  Object.fromEntries(Object.entries(obj).map(([k, v]) => [v, k]))
