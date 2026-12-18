import type { NavigationFailure } from '../errors'
import type {
  NavigationGuardNext,
  NavigationGuardReturn,
  RouteLocationRaw,
  RouteMap,
  RouteMapGeneric,
  RouteRecordInfoGeneric,
  RouteRecordNameGeneric,
} from '../typed-routes'
import type {
  _RouteLocationBase,
  RouteLocationOptions,
  RouteQueryAndHash,
} from '../types'
import type { _Awaitable } from '../types/utils'
import type { LocationQuery } from './query'
import type { MatcherParamsFormatted } from './route-resolver/matchers/matcher-pattern'
import type { EXPERIMENTAL_RouteRecordNormalized } from './router'

// These types fork the classic route locations: only `query`, `matched`, and
// `redirectedFrom` differ. When `TypesConfig['Router']` is an experimental
// router, the classic aliases (e.g. `RouteLocationNormalizedLoaded`) resolve
// to these types.

/**
 * Generic version of {@link EXPERIMENTAL_RouteLocationNormalized}. It is used
 * when no {@link RouteMap} is provided.
 */
export interface EXPERIMENTAL_RouteLocationNormalizedGeneric extends Omit<
  _RouteLocationBase,
  'query' | 'redirectedFrom'
> {
  name: RouteRecordNameGeneric
  /**
   * Object representation of the `search` property of the current location.
   * Every value is an array.
   */
  query: LocationQuery
  /**
   * Contains the location we were initially trying to access before ending up
   * on the current location.
   */
  redirectedFrom: EXPERIMENTAL_RouteLocationNormalized | undefined
  /**
   * Matched records, from the root parent to the matched record. **This
   * property is non-enumerable**.
   */
  matched: EXPERIMENTAL_RouteRecordNormalized[]
}

/**
 * Route record info of the experimental router. Params can be any parsed value
 * (e.g. numbers), not only strings.
 *
 * @internal
 */
export interface EXPERIMENTAL_RouteRecordInfoGeneric extends Omit<
  RouteRecordInfoGeneric,
  'paramsRaw' | 'params'
> {
  paramsRaw: MatcherParamsFormatted
  params: MatcherParamsFormatted
}

/**
 * Named location of the experimental router. `params` can be omitted only when
 * the route has no required params.
 *
 * @internal
 */
export type EXPERIMENTAL_RouteLocationAsNamedTyped<
  RouteMap extends { [K in keyof RouteMap]: RouteRecordInfoGeneric },
  Name extends keyof RouteMap,
> =
  // distribute to keep each name tied to its own params
  Name extends unknown
    ? RouteQueryAndHash &
        RouteLocationOptions & {
          // Extract is needed because keyof can produce numbers
          name: Extract<Name, string | symbol>
          path?: undefined
        } & ({} extends RouteMap[Name]['paramsRaw']
          ? { params?: RouteMap[Name]['paramsRaw'] }
          : { params: RouteMap[Name]['paramsRaw'] })
    : never

/**
 * Location of the experimental router without a `name`, relative to the
 * current location.
 *
 * @internal
 */
export interface EXPERIMENTAL_RouteLocationAsRelativeTyped<
  RouteMap extends { [K in keyof RouteMap]: RouteRecordInfoGeneric },
  Name extends keyof RouteMap,
>
  extends RouteQueryAndHash, RouteLocationOptions {
  name?: undefined
  params?: RouteMap[Name]['paramsRaw']
  path?: undefined
}

/**
 * Type safe version of {@link EXPERIMENTAL_RouteLocationNormalized}.
 */
export interface EXPERIMENTAL_RouteLocationNormalizedTyped<
  RouteMap extends {
    [K in keyof RouteMap]: EXPERIMENTAL_RouteRecordInfoGeneric
  },
  Name extends keyof RouteMap,
> extends Omit<EXPERIMENTAL_RouteLocationNormalizedGeneric, 'params'> {
  // Extract is needed because keyof can produce numbers
  name: Extract<Name, string | symbol>
  params: RouteMap[Name]['params']
}

/**
 * Generic version of {@link EXPERIMENTAL_RouteLocationResolved}. It is used
 * when no {@link RouteMap} is provided.
 */
export interface EXPERIMENTAL_RouteLocationResolvedGeneric
  extends EXPERIMENTAL_RouteLocationNormalizedGeneric, RouteLocationOptions {
  /**
   * Resolved `href` for the route location that will be set on the `<a href="...">`.
   */
  href: string
}

/**
 * Type safe version of {@link EXPERIMENTAL_RouteLocationResolved}.
 */
export interface EXPERIMENTAL_RouteLocationResolvedTyped<
  RouteMap extends {
    [K in keyof RouteMap]: EXPERIMENTAL_RouteRecordInfoGeneric
  },
  Name extends keyof RouteMap,
>
  extends
    EXPERIMENTAL_RouteLocationNormalizedTyped<RouteMap, Name>,
    RouteLocationOptions {
  /**
   * Resolved `href` for the route location that will be set on the `<a href="...">`.
   */
  href: string
}

/**
 * Route location of the experimental router: the current route and the
 * locations passed to navigation guards.
 */
export type EXPERIMENTAL_RouteLocationNormalized<
  Name extends keyof RouteMap = keyof RouteMap,
> = RouteMapGeneric extends RouteMap
  ? EXPERIMENTAL_RouteLocationNormalizedGeneric
  : {
      [N in keyof RouteMap]: EXPERIMENTAL_RouteLocationNormalizedTyped<
        RouteMap,
        N
      >
    }[Name]

/**
 * Route location returned by `router.resolve()` of the experimental router.
 */
export type EXPERIMENTAL_RouteLocationResolved<
  Name extends keyof RouteMap = keyof RouteMap,
> = RouteMapGeneric extends RouteMap
  ? EXPERIMENTAL_RouteLocationResolvedGeneric
  : {
      [N in keyof RouteMap]: EXPERIMENTAL_RouteLocationResolvedTyped<
        RouteMap,
        N
      >
    }[Name]

/**
 * Navigation guard of the experimental router.
 */
export interface EXPERIMENTAL_NavigationGuard {
  (
    to: EXPERIMENTAL_RouteLocationNormalized,
    from: EXPERIMENTAL_RouteLocationNormalized,
    /**
     * @deprecated Return a value from the guard instead of calling `next(value)`.
     * The callback will be removed in a future version of Vue Router.
     */
    next: NavigationGuardNext
  ): _Awaitable<NavigationGuardReturn>
}

/**
 * Navigation hook of the experimental router, called after a navigation is
 * settled.
 */
export interface EXPERIMENTAL_NavigationHookAfter {
  (
    to: EXPERIMENTAL_RouteLocationNormalized,
    from: EXPERIMENTAL_RouteLocationNormalized,
    failure?: NavigationFailure | void
  ): unknown
}

/**
 * Error handler of the experimental router.
 */
export interface EXPERIMENTAL_ErrorListener {
  (
    error: any,
    to: EXPERIMENTAL_RouteLocationNormalized,
    from: EXPERIMENTAL_RouteLocationNormalized
  ): any
}

/**
 * `redirect` option of the experimental route records.
 */
export type EXPERIMENTAL_RouteRecordRedirectOption =
  | RouteLocationRaw
  | ((
      to: EXPERIMENTAL_RouteLocationNormalized,
      from: EXPERIMENTAL_RouteLocationNormalized
    ) => RouteLocationRaw)
