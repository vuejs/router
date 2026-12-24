import { createUnplugin, type UnpluginOptions } from 'unplugin'
import { createRoutesContext } from './core/context'
import {
  MODULE_ROUTES_PATH,
  getVirtualId as _getVirtualId,
  asVirtualId as _asVirtualId,
  routeBlockQueryRE,
  ROUTE_BLOCK_ID,
  ROUTES_LAST_LOAD_TIME,
  VIRTUAL_PREFIX,
  DEFINE_PAGE_QUERY_RE,
  MODULE_RESOLVER_PATH,
} from './core/moduleConstants'
import type { Options } from './options'
import { resolveOptions, DEFAULT_OPTIONS, mergeAllExtensions } from './options'
import { createViteContext } from './core/vite'
import { join } from 'pathe'
import { appendExtensionListToPattern } from './core/utils'
import { createAutoExportPlugin } from '../experimental/data-loaders/auto-exports'
import { diagnostics } from './diagnostics'

export type {
  Options,
  ResolvedOptions,
  RoutesFolder,
  RoutesFolderOption,
  RoutesFolderOptionResolved,
  ParamParsersOptions,
} from './options'
export { resolveOptions } from './options'
export type { TreeNode } from './core/tree'
export type {
  TreeNodeValue,
  TreeNodeValueStatic,
  TreeNodeValueParam,
  TreeNodeValueGroup,
} from './core/treeNodeValue'

export { DEFAULT_OPTIONS }

export {
  compileFilePathMatcher,
  compileHashMatcher,
  compileQueryMatcher,
  compileStringPathMatcher,
  compileTreeNodeMatcher,
} from './codegen/compilePathMatcher'
export { createRootTreeNode, createRouteTree } from './core/tree'
export type { CreateRouteTreeOptions, RouteTree } from './core/tree'
export type {
  CompileFilePathMatcherOptions,
  CompileParamParsersOptions,
  CompileStringPathMatcherOptions,
  CompiledParamMatcher,
  CompiledPathMatcher,
} from './codegen/compilePathMatcher'
export {
  generateParamParserDeclarations,
  getParamParserKind,
} from './codegen/generateParamParsers'
export type {
  ParamParserDeclarations,
  ParamParserEntry,
  ParamParserImport,
  ParamParserKind,
  ParamParserRegistry,
} from './codegen/generateParamParsers'
export { generateRouteTypes } from './codegen/generateDTS'
export { generateResolverModule } from './codegen/generateResolverModule'
export type { GenerateResolverModuleOptions } from './codegen/generateResolverModule'
export type { PageComponentCodeGetter } from './codegen/generateRouteResolver'
export {
  extractDefinePageInfo,
  transformPageComponent,
} from './core/definePage'
export type {
  DefinePageInfo,
  TransformPageComponentOptions,
  TransformPageComponentResult,
} from './core/definePage'
export type { GenerateRouteTypesOptions } from './codegen/generateDTS'
export { comparePathScore } from '../experimental/route-resolver/matchers/path-score'

export { AutoExportLoaders } from '../experimental/data-loaders/auto-exports'
export type { AutoExportLoadersOptions } from '../experimental/data-loaders/auto-exports'

export default createUnplugin<Options | undefined>((opt = {}, meta) => {
  // recreated in `configResolved()` if Vite has a different root
  let options = resolveOptions({ ...opt, _framework: meta.framework })
  if (opt.caseSensitive == null) diagnostics.VUE_ROUTER_B0030()
  let ctx = createRoutesContext(options)
  // watchers only update a dev server, builds close them in `buildEnd()`
  let isDevServer = false
  // sourcemaps are only needed in dev or in builds that emit them
  let needsSourcemap = true

  function getVirtualId(id: string) {
    if (options._inspect) return id
    return _getVirtualId(id)
  }

  function asVirtualId(id: string) {
    // for inspection
    if (options._inspect) return id
    return _asVirtualId(id)
  }

  // globs of the page components, for the transform filters. The filters must
  // call it in a getter: Vite reads them after `configResolved()`
  function getPageGlobs() {
    const pageFilePattern = appendExtensionListToPattern(
      options.filePatterns,
      mergeAllExtensions(options)
    )
    return options.routesFolder.flatMap(routeOption =>
      pageFilePattern.map(pattern => join(routeOption.src, pattern))
    )
  }

  const plugins: UnpluginOptions[] = [
    {
      name: 'vue-router',
      enforce: 'pre',

      resolveId: {
        filter: {
          id: new RegExp(
            `^${MODULE_ROUTES_PATH}$|^${MODULE_RESOLVER_PATH}$|${routeBlockQueryRE.source}`
          ),
        },
        handler(id) {
          // vue-router/auto-routes
          // vue-router/auto-resolver
          if (id === MODULE_ROUTES_PATH || id === MODULE_RESOLVER_PATH) {
            // must be a virtual module
            return asVirtualId(id)
          }

          // otherwisse we know it matched the routeBlockQueryRE
          // this allows us to skip the route block module as a whole since we already parse it
          return ROUTE_BLOCK_ID
        },
      },

      async buildStart() {
        await ctx.scanPages(options.watch && isDevServer)
      },

      buildEnd() {
        ctx.stopWatcher()
      },

      // detects `definePage()` inside page components
      transform: {
        filter: {
          id: {
            get include() {
              return [...getPageGlobs(), DEFINE_PAGE_QUERY_RE]
            },
            exclude: options.exclude,
          },
        },
        handler(code, id) {
          // remove the `definePage()` from the file or isolate it
          return ctx.definePageTransform(code, id, {
            sourcemap: needsSourcemap,
          })
        },
      },

      load: {
        filter: {
          id: {
            include: [
              // virtualized ids only
              new RegExp(`^${ROUTE_BLOCK_ID}$`),
              new RegExp(`^${VIRTUAL_PREFIX}${MODULE_ROUTES_PATH}$`),
              new RegExp(`^${VIRTUAL_PREFIX}${MODULE_RESOLVER_PATH}$`),
            ],
          },
        },
        handler(id) {
          // remove the <route> block as it's parsed by the plugin
          // stub it with an empty module
          if (id === ROUTE_BLOCK_ID) {
            return {
              code: `export default {}`,
              map: null,
            }
          }

          // we need to use a virtual module so that vite resolves the vue-router/auto-routes
          // dependency correctly
          const resolvedId = getVirtualId(id)

          // vue-router/auto-routes
          if (resolvedId === MODULE_ROUTES_PATH) {
            ROUTES_LAST_LOAD_TIME.update()
            return ctx.generateRoutes()
          }

          // vue-router/auto-resolver
          if (resolvedId === MODULE_RESOLVER_PATH) {
            ROUTES_LAST_LOAD_TIME.update()
            return ctx.generateResolver()
          }

          return // ok TS...
        },
      },

      // for HMR
      vite: {
        configResolved(config) {
          // vitejs/vite#24337: skip sourcemaps in builds that don't emit them.
          // Any environment may enable them (e.g. SSR), so check all of them.
          needsSourcemap =
            config.command !== 'build' ||
            !!config.build.sourcemap ||
            Object.values(config.environments).some(
              env => !!env.build.sourcemap
            )

          if (!opt.root && config.root !== options.root) {
            options = resolveOptions({
              ...opt,
              // already normalized, avoids repeating its warnings
              extensions: options.extensions,
              root: config.root,
              _framework: meta.framework,
            })
            // no-op unless the plugin instance is reused by another server
            ctx.stopWatcher()
            ctx = createRoutesContext(options)
          }
        },

        configureServer(server) {
          isDevServer = true
          // Cast needed: Vite version differences in monorepo
          ctx.setServerContext(createViteContext(server))
        },
      },
    },
  ]

  // Experimental options
  if (options.experimental.autoExportsDataLoaders) {
    plugins.push(
      createAutoExportPlugin({
        transformFilter: {
          get include() {
            return getPageGlobs()
          },
          exclude: options.exclude,
        },
        get loadersPathsGlobs() {
          return options.experimental.autoExportsDataLoaders!
        },
        get root() {
          return options.root
        },
      })
    )
  }

  return plugins
})

export { createRoutesContext }
export { getFileBasedRouteName, getPascalCaseRouteName } from './core/utils'

// Route Tree and edition
export { createTreeNodeValue } from './core/treeNodeValue'
export { EditableTreeNode } from './core/extendRoutes'

/**
 * Adds useful auto imports to the AutoImport config:
 * @example
 * ```js
 * import { VueRouterAutoImports } from 'vue-router/unplugin'
 *
 * AutoImport({
 *   imports: [VueRouterAutoImports],
 * }),
 * ```
 */
export const VueRouterAutoImports: Record<
  string,
  Array<string | [importName: string, alias: string]>
> = {
  'vue-router': [
    'useRoute',
    'useRouter',
    'onBeforeRouteUpdate',
    'onBeforeRouteLeave',
    // NOTE: the typing seems broken locally, so instead we export it directly from vue-router/experimental
    // 'definePage',
  ],
  'vue-router/experimental': ['definePage'],
}
