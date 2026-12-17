import { decode, PLUS_RE } from './encoding'
import { isArray } from '../utils'
import { diagnostics } from '../diagnostics'

/**
 * Possible values in normalized {@link LocationQuery}. A key without a value
 * (`?a`) gives an empty string, like `?a=`.
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 */
export type LocationQueryValue = string

/**
 * Possible values when defining a query. `undefined` allows to remove a value.
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 */
export type LocationQueryValueRaw = LocationQueryValue | number | undefined

/**
 * Normalized query object that appears in {@link RouteLocationNormalized}.
 * Every present key has a non empty array value. `?a` and `?a=` give
 * `{ a: [''] }`.
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 */
export type LocationQuery = Record<string, LocationQueryValue[] | undefined>

/**
 * Loose {@link LocationQuery} object that can be passed to functions like
 * {@link Router.push} and {@link Router.replace} or anywhere when creating a
 * {@link RouteLocationRaw}
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 */
export type LocationQueryRaw = Record<
  string | number,
  LocationQueryValueRaw | LocationQueryValueRaw[]
>

/**
 * Transforms a queryString into a {@link LocationQuery} object. Accept both, a
 * version with the leading `?` and without. Uses `Object.create(null)` so the
 * returned object cannot be exploited via prototype pollution.
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 *
 * @param search - search string to parse
 * @returns a query object
 */
export function experimental_parseQuery(search: string): LocationQuery {
  const query: LocationQuery = Object.create(null)
  if (search === '' || search === '?') return query
  const searchParams = (search[0] === '?' ? search.slice(1) : search).split('&')
  for (let i = 0; i < searchParams.length; ++i) {
    const searchParam = searchParams[i].replace(PLUS_RE, ' ')
    const eqPos = searchParam.indexOf('=')
    const key = decode(eqPos < 0 ? searchParam : searchParam.slice(0, eqPos))
    const value = eqPos < 0 ? '' : decode(searchParam.slice(eqPos + 1))

    query[key] ??= []
    query[key].push(value)
  }
  return query
}

/**
 * Transforms a {@link LocationQueryRaw} into a {@link LocationQuery} by casting
 * numbers into strings, wrapping non array values in an array, and removing
 * nullish values. A key without values is removed. Uses `Object.create(null)`
 * so the returned object cannot be exploited via prototype pollution.
 *
 * FIXME: remove the wrapping once only arrays are accepted in
 * {@link LocationQueryRaw}.
 *
 * Exported for framework integrations. Does not follow semver.
 *
 * @internal
 *
 * @param query - query object to normalize
 * @returns a normalized query object
 */
export function experimental_normalizeQuery(
  query: LocationQueryRaw | undefined
): LocationQuery {
  const normalizedQuery: LocationQuery = Object.create(null)

  for (const key in query) {
    const value = query[key]
    // param parsers can return null
    const values = (isArray(value) ? value : [value])
      .filter(v => v != null)
      .map(String)
    if (values.length) normalizedQuery[key] = values
  }

  return normalizedQuery
}

/**
 * Warns about raw query values that are not arrays. Dev only.
 * FIXME: remove with the non array normalization in
 * {@link experimental_normalizeQuery}.
 *
 * @param query - raw query passed by the user
 */
export function warnNonArrayQueryValues(query: LocationQueryRaw | undefined) {
  let values: { key: string; value: string }[] | undefined

  for (const key in query) {
    const value = query[key]
    if (value != null && !isArray(value)) {
      ;(values ??= []).push({ key, value: JSON.stringify(value) })
    }
  }

  // warn once per location so a query with several non array values only
  // reports once
  if (values) diagnostics.VUE_ROUTER_D0002({ values })
}
