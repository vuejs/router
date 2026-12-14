import { miss } from '../errors'
import { defineParamParser } from './define-param-parser'

/**
 * Native Param parser for booleans. Accepts only `true` and `false`.
 *
 * @internal
 */
export const PARAM_PARSER_BOOL = defineParamParser<boolean>({
  get: value => (value === 'true' ? true : value === 'false' ? false : miss()),
  set: String,
})
