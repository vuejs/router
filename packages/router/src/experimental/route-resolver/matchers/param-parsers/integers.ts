import { miss } from '../errors'
import { defineParamParser } from './define-param-parser'

/**
 * Native Param parser for integers.
 *
 * @internal
 */
export const PARAM_PARSER_INT = defineParamParser<number>({
  get: value => {
    const num = Number(value)
    return value && Number.isSafeInteger(num) ? num : miss()
  },
  set: String,
})
