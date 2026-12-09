import type { MatcherQueryParamsValue } from '../matcher-pattern'
import type { ParamParser } from './types'

/**
 * Native Param parser for strings. This is a permissive parser that will
 * transform `null` and `undefined` values to empty strings in single mode.
 * It's meant to be used for query params. It doesn't make much sense to use it
 * for path params will be `null | string | string[]` (all cases combined).
 *
 * @internal
 */
export const PARAM_PARSER_STRING = {
  get: value => value ?? '',
  set: value =>
    Array.isArray(value) ? value.map(String) : String(value ?? ''),
} satisfies ParamParser<
  string | string[],
  MatcherQueryParamsValue,
  string | string[] | null | undefined
>
