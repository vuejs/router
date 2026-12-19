export { experimental_createRouter, normalizeRouteRecord } from './router'
export type { EXPERIMENTAL_RouteRecordPropsOption } from './route-props'
export type {
  EXPERIMENTAL_Router_Base,
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouteRecordNormalized,
  EXPERIMENTAL_RouterOptions_Base,
  EXPERIMENTAL_RouterOptions,
  EXPERIMENTAL_RouteRecordRaw,
  EXPERIMENTAL_RouteRecord_Base,
  EXPERIMENTAL_RouteRecord_Group,
  EXPERIMENTAL_RouteRecordNormalized_Group,
  EXPERIMENTAL_RouteRecord_Matchable,
  EXPERIMENTAL_RouteRecordNormalized_Matchable,
} from './router'
export type {
  EXPERIMENTAL_RouteLocationNormalized,
  EXPERIMENTAL_RouteLocationNormalizedGeneric,
  EXPERIMENTAL_RouteLocationNormalizedTyped,
  EXPERIMENTAL_RouteLocationResolved,
  EXPERIMENTAL_RouteLocationResolvedGeneric,
  EXPERIMENTAL_RouteLocationResolvedTyped,
  EXPERIMENTAL_NavigationGuard,
  EXPERIMENTAL_NavigationHookAfter,
  EXPERIMENTAL_ErrorListener,
  EXPERIMENTAL_RouteRecordRedirectOption,
} from './route-location'

export {
  ScrollRestoration,
  useScrollRestoration,
  type ScrollRestorationContext,
  type ScrollRestorationHistoryEntry,
  type ScrollRestorationPluginOptions,
  type ScrollRestorationPosition,
  type ScrollRestorationSessionEntry,
  type UseScrollRestorationOptions,
  SCROLL_RESTORATION_CAPTURE_DEFAULT,
  SCROLL_RESTORATION_RESTORE_DEFAULT,
  SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT,
} from './scroll-restoration'

export { createNavigationHistory } from '../history/navigation'

export { RouterLink, useLink } from './RouterLink'
export type {
  _RouterLinkI,
  LinkClass,
  LinkActiveState,
  RouterLinkProps,
  RouterLinkSlotScope,
  UseLinkOptions,
  UseLinkReturn,
} from './RouterLink'

export { RouterView } from './RouterView'
export type { RouterViewProps } from './RouterView'

export { onRouteRendered } from './on-route-rendered'
export type { OnRouteRenderedCallback } from './on-route-rendered'

export { createFixedResolver } from './route-resolver/resolver-fixed'
export {
  createDynamicResolver,
  type EXPERIMENTAL_ResolverDynamic,
  type EXPERIMENTAL_ResolverDynamicRecordRaw,
} from './route-resolver/resolver-dynamic'
export {
  parseClassicPath,
  type ClassicPathOptions,
} from './route-resolver/matchers/matcher-pattern-path-classic'
export {
  MatcherPatternPathStatic,
  MatcherPatternPathDynamic,
} from './route-resolver/matchers/matcher-pattern'

export type {
  EmptyParams,
  MatcherPattern,
  MatcherPatternHash,
  MatcherPatternPath,
  MatcherParamsFormatted,
  MatcherQueryParams,
  MatcherQueryParamsValue,
  MatcherPatternPathDynamic_ParamOptions,
} from './route-resolver/matchers/matcher-pattern'

export { MatcherPatternHashParam } from './route-resolver/matchers/matcher-pattern-hash'

export {
  type MatcherPatternQuery,
  MatcherPatternQueryParam,
} from './route-resolver/matchers/matcher-pattern-query'

export {
  PARAM_PARSER_INT,
  PARAM_PARSER_BOOL,
  type ParamParser,
  defineParamParser,
  defineHashParamParser,
  defineParamParserRaw,
  defineQueryParser,
  type QueryParser,
  type QueryParserOptions,
} from './route-resolver/matchers/param-parsers'

export { miss } from './route-resolver/matchers/errors'

// Runtime exports (definePage macro)
export {
  definePage,
  type DefinePage,
  type ParamParserType,
  type ParamParserType_Native,
  type ParamParserTypeOf,
  type DefinePageParamRequiredOrDefault,
  type DefinePageHashParamOptions,
  type DefinePagePathParamOptions,
  type DefinePageQueryParamOptions,
  type DefinePageQueryParams,
  type QueryParserName,
} from './runtime'

// Data loaders exports
export {
  // Core
  DataLoaderPlugin,
  reroute,
  useIsDataLoading,
  type DataLoaderPluginOptions,
  type SetupLoaderGuardOptions,
  // Loader types
  type UseDataLoader,
  type UseDataLoaderInternals,
  type UseDataLoaderResult,
  type DataLoaderContextBase,
  type DataLoaderEntryBase,
  type DefineDataLoaderOptionsBase_LaxData,
  type DefineDataLoaderOptionsBase_DefinedData,
  type DefineLoaderFn,
  // Utilities
  getCurrentContext,
  setCurrentContext,
  withLoaderContext,
  type LoaderContext,
  trackRoute,
  toLazyValue,
  // Types config
  type ErrorDefault,
} from './data-loaders/entries/index'

// Basic loader
export {
  defineBasicLoader,
  type DefineDataLoaderOptions_LaxData,
  type DefineDataLoaderOptions_DefinedData,
  type DataLoaderContext,
  type UseDataLoaderBasic_LaxData,
  type UseDataLoaderBasic_DefinedData,
  type DataLoaderBasicEntry,
  // deprecated
  type DefineDataLoaderOptions,
  type UseDataLoaderBasic,
} from './data-loaders/defineLoader'

// FIXME: this was getting merged with non experimental code
// it should only affect when importing from experimental
// this means some interfaces import from experimental from core and they shouldn't
// we need to refactor those interface to be outside of experimental

// in the new experimental router, there are only parents
// this should create type errors if someone is relying on children
// declare module 'vue-router' {
//   export interface RouteLocationMatched {
//     /**
//      * The experimental router uses a `parent` property instead of `children`.
//      */
//     children?: never
//   }
// }

/**
 * Internal functions and types for the experimental router.
 * They should all be prefixed with `_` to avoid conflicts with the public API.
 */
export {
  normalizeParamParser as _normalizeParamParser,
  type ExtractParamParserType as _ExtractParamParserType,
  type ExtractQueryParserParams as _ExtractQueryParserParams,
  type ExtractQueryParserParamsRaw as _ExtractQueryParserParamsRaw,
} from './route-resolver/matchers/param-parsers'
export { MatchMiss as _MatchMiss } from './route-resolver/matchers/errors'
export {
  mergeRouteRecord as _mergeRouteRecord,
  mergeRouteRecordViews as _mergeRouteRecordViews,
  type ParamParsers as _ParamParsers,
  type ParamParsers_Native as _ParamParsers_Native,
  type QueryParsers as _QueryParsers,
  type DefinePageHashParamOptionsAny as _DefinePageHashParamOptionsAny,
  type DefinePageQueryParamOptionsAny as _DefinePageQueryParamOptionsAny,
  type PathParamNamesForFilePath as _PathParamNamesForFilePath,
  type RoutePropsForFilePath as _RoutePropsForFilePath,
} from './runtime'
export { NavigationResult as _NavigationResult } from './data-loaders/entries/index'

/**
 * For official external integrations like Nuxt. Does not follow semver.
 */
export {
  experimental_parseURL as _parseURL,
  parseEncodedURL as _parseEncodedURL,
  experimental_stringifyURL as _stringifyURL,
} from './location'
export { getLinkActiveState as _getLinkActiveState } from './RouterLink'
export {
  experimental_parseQuery as _parseQuery,
  experimental_normalizeQuery as _normalizeQuery,
  type LocationQuery as _LocationQuery,
  type LocationQueryRaw as _LocationQueryRaw,
  type LocationQueryValue as _LocationQueryValue,
  type LocationQueryValueRaw as _LocationQueryValueRaw,
} from './query'
// the classic stringifyQuery already handles experimental queries
export { stringifyQuery as _stringifyQuery } from '../query'
export {
  encodePath as _encodePath,
  encodeParam as _encodeParam,
  encodeQueryKey as _encodeQueryKey,
  encodeQueryValue as _encodeQueryValue,
  encodeHash as _encodeHash,
  decode as _decode,
} from './encoding'
