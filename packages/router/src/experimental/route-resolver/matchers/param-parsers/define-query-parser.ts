import type { LocationQuery } from '../../../query'
import type {
  MatcherParamsFormatted,
  MatcherQueryParams,
} from '../matcher-pattern'
import type { MatcherPatternQuery } from '../matcher-pattern-query'
import type { StandardSchemaV1 } from './standard-schema-types'
import { normalizeParamParser } from './standard-schema'

/**
 * Options of {@link defineQueryParser}.
 *
 * @typeParam TParams - params added to `route.params`
 * @typeParam TParamsRaw - params accepted when navigating
 */
export interface QueryParserOptions<
  TParams extends MatcherParamsFormatted,
  TParamsRaw extends MatcherParamsFormatted = TParams,
> {
  /**
   * Reads the whole query and returns the params to add to `route.params`.
   * Throw with `miss()` or return `null` to not match the route. Can also be
   * a Standard Schema (e.g. Zod, Valibot): invalid values do not match.
   */
  get:
    | ((query: LocationQuery) => TParams | null)
    | StandardSchemaV1<unknown, TParams>

  /**
   * Returns the query keys to write from all the params of the route. A
   * nullish value removes the key from the URL.
   */
  set: (params: TParamsRaw) => MatcherQueryParams
}

/**
 * Query parser created by {@link defineQueryParser}.
 */
export interface QueryParser<
  TParams extends MatcherParamsFormatted = MatcherParamsFormatted,
  TParamsRaw extends MatcherParamsFormatted = TParams,
> extends MatcherPatternQuery<TParams, TParamsRaw> {}

/**
 * Defines a parser that reads the whole query and adds several params to
 * `route.params`. Use it in `definePage()` with `params.query.$parsers`.
 *
 * @example
 * ```ts
 * // src/params/search.ts
 * export const parser = defineQueryParser({
 *   get: query => ({ q: query.q?.[0] ?? '', tags: query.tag ?? [] }),
 *   set: ({ q, tags }) => ({ q: q || undefined, tag: tags }),
 * })
 * ```
 */
/*! #__NO_SIDE_EFFECTS__ */
export function defineQueryParser<
  TParams extends MatcherParamsFormatted,
  TParamsRaw extends MatcherParamsFormatted = TParams,
>({
  get,
  set,
}: QueryParserOptions<TParams, TParamsRaw>): QueryParser<TParams, TParamsRaw> {
  return {
    match:
      '~standard' in get
        ? normalizeParamParser<TParams, MatcherQueryParams>(get).get!
        : get,
    build: set,
  }
}

/**
 * Extracts the params that a query parser adds to `route.params`.
 *
 * @internal
 */
export type ExtractQueryParserParams<QP> =
  QP extends MatcherPatternQuery<infer TParams, any> ? TParams : never

/**
 * Extracts the params that a query parser accepts when navigating.
 *
 * @internal
 */
export type ExtractQueryParserParamsRaw<QP> =
  QP extends MatcherPatternQuery<any, infer TParamsRaw> ? TParamsRaw : never
