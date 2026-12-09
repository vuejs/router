import { miss } from '../errors'
import { defineParamParser } from './define-param-parser'

/**
 * Native Param parser for booleans. A query key without a value (`?flag` or
 * `?flag=`) is `true`.
 *
 * @internal
 */
export const PARAM_PARSER_BOOL = defineParamParser<boolean>({
  get: value => {
    const lowercaseValue = value.toLowerCase()
    return !lowercaseValue || lowercaseValue === 'true'
      ? true
      : lowercaseValue === 'false'
        ? false
        : miss()
  },
  set: String,
})
