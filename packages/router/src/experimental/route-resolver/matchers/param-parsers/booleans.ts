import { miss } from '../errors'
import type { ParamParser } from './types'

const PARAM_BOOLEAN_SINGLE = {
  get: (value: string) => {
    const lowercaseValue = value.toLowerCase()
    if (lowercaseValue === 'true') return true
    if (lowercaseValue === 'false') return false
    miss()
  },
  set: (value: boolean) => String(value),
} satisfies ParamParser<boolean, string>

/**
 * Native Param parser for booleans. Accepts only `true` and `false`
 * (case-insensitive).
 *
 * @internal
 */
export const PARAM_PARSER_BOOL = {
  get: value =>
    Array.isArray(value)
      ? value
          .filter((v): v is string => v != null)
          .map(PARAM_BOOLEAN_SINGLE.get)
      : value != null
        ? PARAM_BOOLEAN_SINGLE.get(value)
        : undefined,
  set: value =>
    Array.isArray(value)
      ? value.map(PARAM_BOOLEAN_SINGLE.set)
      : value != null
        ? PARAM_BOOLEAN_SINGLE.set(value)
        : value,
} satisfies ParamParser<boolean | boolean[] | null | undefined>
