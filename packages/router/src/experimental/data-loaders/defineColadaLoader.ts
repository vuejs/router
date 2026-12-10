import {
  computed,
  getCurrentScope,
  shallowRef,
  watch,
  type ComputedRef,
  type ShallowRef,
} from 'vue'
import {
  type DefineQueryOptions,
  type UseQueryEntry,
  type UseQueryReturn,
  useQuery,
  useQueryCache,
  toCacheKey,
} from '@pinia/colada'
import {
  createDataLoader,
  type DataLoaderContextBase,
  type DataLoaderEntryBase,
  type DefineDataLoaderOptionsBase_DefinedData,
  type DefineDataLoaderOptionsBase_LaxData,
  type UseDataLoader,
  type UseDataLoaderResult,
} from './createDataLoader'
import type { NavigationResult } from './navigation-result'
import { ABORT_CONTROLLER_KEY, APP_KEY, PENDING_LOCATION_KEY } from './symbols'
import { isSubsetOf, trackRoute, type _PromiseMerged } from './utils'
import type { ErrorDefault } from './types-config'
import type {
  RouteLocationNormalizedLoaded,
  RouteMap,
} from '../../typed-routes'
import type { LocationQuery } from '../../query'

/**
 * Creates a Pinia Colada data loader with `data` is always defined.
 *
 * @param name - name of the route to have typed routes
 * @param queryOptions - function that returns the query options for a route
 * @param options - options to configure the data loader
 */
export function defineColadaLoader<Name extends keyof RouteMap, Data>(
  name: Name,
  queryOptions: DefineColadaLoaderQueryOptions<Name, Data>,
  options?: DefineDataColadaLoaderOptions_DefinedData
): UseDataLoaderColada_DefinedData<Data>

/**
 * Creates a Pinia Colada data loader with `data` is possibly `undefined`.
 *
 * @param name - name of the route to have typed routes
 * @param queryOptions - function that returns the query options for a route
 * @param options - options to configure the data loader
 */
export function defineColadaLoader<Name extends keyof RouteMap, Data>(
  name: Name,
  queryOptions: DefineColadaLoaderQueryOptions<Name, Data>,
  options: DefineDataColadaLoaderOptions_LaxData
): UseDataLoaderColada_LaxData<Data>

/**
 * Creates a Pinia Colada data loader with `data` is always defined.
 *
 * @param queryOptions - function that returns the query options for a route
 * @param options - options to configure the data loader
 */
export function defineColadaLoader<Data>(
  queryOptions: DefineColadaLoaderQueryOptions<keyof RouteMap, Data>,
  options?: DefineDataColadaLoaderOptions_DefinedData
): UseDataLoaderColada_DefinedData<Data>

/**
 * Creates a Pinia Colada data loader with `data` is possibly `undefined`.
 *
 * @param queryOptions - function that returns the query options for a route
 * @param options - options to configure the data loader
 */
export function defineColadaLoader<Data>(
  queryOptions: DefineColadaLoaderQueryOptions<keyof RouteMap, Data>,
  options: DefineDataColadaLoaderOptions_LaxData
): UseDataLoaderColada_LaxData<Data>

export function defineColadaLoader<Data>(
  nameOrQueryOptions:
    | keyof RouteMap
    | DefineColadaLoaderQueryOptions<keyof RouteMap, Data>,
  queryOptionsOrOptions?:
    | DefineColadaLoaderQueryOptions<keyof RouteMap, Data>
    | DefineDataColadaLoaderOptions_LaxData,
  options: DefineDataColadaLoaderOptions_LaxData = {}
): UseDataLoaderColada_LaxData<Data> {
  let queryOptions = queryOptionsOrOptions as DefineColadaLoaderQueryOptions<
    keyof RouteMap,
    Data
  >
  if (typeof nameOrQueryOptions === 'function') {
    options = (queryOptionsOrOptions as typeof options) || {}
    queryOptions = nameOrQueryOptions
  }
  type Entry = DataLoaderColadaEntry<Data, ErrorDefault>

  const getQueryOptions = (to: RouteLocationNormalizedLoaded) =>
    queryOptions(to, { signal: to.meta[ABORT_CONTROLLER_KEY]?.signal })

  const useDataLoader = createDataLoader<Data, Entry>(options, {
    initial(entry, to, router) {
      if (entry.query) return undefined
      entry.route = shallowRef(to)
      entry.tracked = new Map()
      const queryCache = useQueryCache()
      const queryOptions = (entry.queryOptions = () => {
        const [trackedRoute, params, query, hash] = trackRoute(
          entry.route.value
        )
        const resolved = getQueryOptions(trackedRoute)
        return {
          // the loader refreshes on navigation, before components mount
          refetchOnMount: false,
          ...resolved,
          query: context => {
            // reads in the query function are tracked too
            entry.tracked.set(toCacheKey(resolved.key), { params, query, hash })
            // needed for automatic refetching and nested loaders
            return router[APP_KEY].runWithContext(() => resolved.query(context))
          },
        }
      })
      let last: UseQueryEntry<Data, ErrorDefault> | undefined
      entry.query = computed(
        () => (last = queryCache.ensure(queryOptions(), last))
      )
      // hydrated or cached data is used as is
      return entry.query.value.state.value.data
    },

    fetch(entry, to, _router, reload) {
      const { query } = entry
      if (entry.route.value !== to) {
        // refetch only if a tracked property of the route changed
        const tracked = entry.tracked.get(toCacheKey(getQueryOptions(to).key))
        const from = entry.route.value
        // `from` is settled: drop its listener so routes do not retain each other
        from.meta[ABORT_CONTROLLER_KEY]?.signal.removeEventListener(
          'abort',
          entry.restore!
        )
        // binds the query to `to`
        entry.route.value = to
        // a failed navigation binds the query back to `from`
        to.meta[ABORT_CONTROLLER_KEY]?.signal.addEventListener(
          'abort',
          (entry.restore = () => {
            if (entry.route.value === to) entry.route.value = from
          })
        )
        reload =
          !tracked ||
          // an ongoing query has incomplete tracked reads
          query.value.asyncStatus.value === 'loading' ||
          !isSubsetOf(tracked.params, to.params) ||
          !isSubsetOf(tracked.query, to.query) ||
          (tracked.hash.v != null && tracked.hash.v !== to.hash)
      }
      const queryEntry = query.value
      return (
        useQueryCache()
          [reload ? 'fetch' : 'refresh'](queryEntry)
          // errors are read from the state
          .catch(() => queryEntry.state.value)
          .then(({ data, error }) => {
            if (error) throw error
            return data as Data
          })
      )
    },

    extend(entry, router) {
      const { query } = entry
      // raw state, used by nested loaders
      let state = computed(() => query.value.state.value)
      // nested loaders have no scope: these effects are for components
      if (getCurrentScope()) {
        // tracks the queries (active, refetch on mount, focus, reconnect)
        // and shows placeholder data in the state
        state = useQuery(entry.queryOptions).state
        trackChildren(entry)
        // sync changes made outside of navigations (e.g. invalidation)
        watch(
          () => query.value.state.value,
          ({ data, error }) => {
            if (!router[PENDING_LOCATION_KEY]) {
              entry.data.value = data
              entry.error.value = error
            }
          }
        )
      }
      const load = (to = router.currentRoute.value, reload?: boolean) =>
        router[APP_KEY]
          .runWithContext(() =>
            useDataLoader._.load(to, router, undefined, undefined, reload)
          )
          .then(() => query.value.state.value)
      const asyncStatus = computed(() => query.value.asyncStatus.value)
      return {
        refetch: (to?: RouteLocationNormalizedLoaded) => load(to, true),
        refresh: (to?: RouteLocationNormalizedLoaded) => load(to),
        state,
        status: computed(() => state.value.status),
        isPending: computed(() => state.value.status === 'pending'),
        asyncStatus,
        // the entry's isLoading drives the commit: it is not written from here
        isLoading: computed(() => asyncStatus.value === 'loading'),
      }
    },
  }) as UseDataLoaderColada_LaxData<Data>

  return useDataLoader
}

/**
 * Nested queries stay active while a component uses their parent.
 */
// NOTE: children are stored per entry, not per query key, and persist across
// navigations: a cached query skips its function and keeps its old children.
// Loaders can then be children of each other, so clearing children on reruns
// is not enough to avoid cycles. Storing children per key would remove the
// stale links.
function trackChildren(
  parent: DataLoaderEntryBase,
  visited = new Set([parent])
) {
  parent.children.forEach(child => {
    if (visited.has(child)) return
    visited.add(child)
    const { queryOptions } = child as Partial<DataLoaderColadaEntry<unknown>>
    if (queryOptions) useQuery(queryOptions)
    trackChildren(child, visited)
  })
}

/**
 * Function that returns the query options of a Pinia Colada data loader for a
 * route, e.g. created with `defineQueryOptions()`.
 *
 * @param to - Route to load the data
 * @param context - Context of the navigation
 */
export type DefineColadaLoaderQueryOptions<
  Name extends keyof RouteMap,
  Data,
> = (
  to: RouteLocationNormalizedLoaded<Name>,
  context: DataColadaLoaderContext
) => DefineQueryOptions<Data, ErrorDefault, any>

/**
 * Options for `defineColadaLoader` when the data is possibly `undefined`.
 */
export interface DefineDataColadaLoaderOptions_LaxData extends DefineDataLoaderOptionsBase_LaxData {}

/**
 * Options for `defineColadaLoader` when the data is always defined.
 */
export interface DefineDataColadaLoaderOptions_DefinedData extends DefineDataLoaderOptionsBase_DefinedData {}

/**
 * @internal
 */
export interface DataColadaLoaderContext extends DataLoaderContextBase {}

export interface UseDataLoaderColadaResult<
  TData,
  TError = ErrorDefault,
  TDataInitial extends TData | undefined = TData | undefined,
>
  extends
    UseDataLoaderResult<TData | TDataInitial, ErrorDefault>,
    Pick<
      UseQueryReturn<TData, TError, TDataInitial>,
      'isPending' | 'status' | 'asyncStatus' | 'state'
    > {
  /**
   * Equivalent to `useQuery().refetch()`. Refetches the data no matter if its stale or not.
   * @see reload - It also calls `refetch()` but returns an empty promise
   */
  refetch: (
    to?: RouteLocationNormalizedLoaded
  ) => ReturnType<UseQueryReturn<TData, TError, TDataInitial>['refetch']>

  /**
   * Equivalent to `useQuery().refresh()`. Refetches the data **only** if it's stale.
   */
  refresh: (
    to?: RouteLocationNormalizedLoaded
  ) => ReturnType<UseQueryReturn<TData, TError, TDataInitial>['refetch']>

  /**
   * Whether the query is fetching. Equivalent to `useQuery().isLoading`.
   */
  isLoading: ComputedRef<boolean>
}

/**
 * Data Loader composable returned by `defineColadaLoader()`.
 */
export interface UseDataLoaderColada_LaxData<Data> extends UseDataLoader<
  Data | undefined,
  ErrorDefault
> {
  /**
   * Data Loader composable returned by `defineColadaLoader()`.
   *
   * @example
   * Returns the Data loader data, isLoading, error etc. Meant to be used in `setup()` or `<script setup>` **without `await`**:
   * ```vue
   * <script setup>
   * const { data, isLoading, error } = useUserData()
   * </script>
   * ```
   *
   * @example
   * It also returns a promise of the data when used in nested loaders. Note this `data` is **not a ref**. This is not meant to be used in `setup()` or `<script setup>`.
   * ```ts
   * export const useUserConnections = defineLoader(async () => {
   *   const user = await useUserData()
   *   return fetchUserConnections(user.id)
   * })
   * ```
   */
  (): _PromiseMerged<
    Exclude<Data, NavigationResult | undefined>,
    UseDataLoaderColadaResult<Exclude<Data, NavigationResult> | undefined>
  >
}

/**
 * Data Loader composable returned by `defineColadaLoader()`.
 */
export interface UseDataLoaderColada_DefinedData<TData> extends UseDataLoader<
  TData,
  ErrorDefault
> {
  /**
   * Data Loader composable returned by `defineColadaLoader()`.
   *
   * @example
   * Returns the Data loader data, isLoading, error etc. Meant to be used in `setup()` or `<script setup>` **without `await`**:
   * ```vue
   * <script setup>
   * const { data, isLoading, error } = useUserData()
   * </script>
   * ```
   *
   * @example
   * It also returns a promise of the data when used in nested loaders. Note this `data` is **not a ref**. This is not meant to be used in `setup()` or `<script setup>`.
   * ```ts
   * export const useUserConnections = defineLoader(async () => {
   *   const user = await useUserData()
   *   return fetchUserConnections(user.id)
   * })
   * ```
   */
  (): _PromiseMerged<
    Exclude<TData, NavigationResult | undefined>,
    UseDataLoaderColadaResult<
      Exclude<TData, NavigationResult>,
      ErrorDefault,
      Exclude<TData, NavigationResult>
    >
  >
}

export interface DataLoaderColadaEntry<
  TData,
  TError = unknown,
  TDataInitial extends TData | undefined = TData | undefined,
> extends DataLoaderEntryBase<TData, TError, TDataInitial> {
  /**
   * Route the query is bound to.
   */
  route: ShallowRef<RouteLocationNormalizedLoaded>

  /**
   * Tracked routes to know when the data should be refreshed. Key is the key of the query.
   */
  tracked: Map<string, TrackedRoute>

  /**
   * Query options bound to {@link route}. Components pass them to `useQuery()`.
   */
  queryOptions: () => DefineQueryOptions<TData, TError, TDataInitial>

  /**
   * Query entry of {@link route}.
   */
  query: ComputedRef<UseQueryEntry<TData, TError, TDataInitial>>

  /**
   * Binds the query back to the previous route when the navigation fails.
   */
  restore?: () => void
}

interface TrackedRoute {
  params: Partial<LocationQuery>
  query: Partial<LocationQuery>
  hash: { v: string | null }
}
