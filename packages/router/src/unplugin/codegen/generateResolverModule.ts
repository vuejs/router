import type { RouteTree } from '../core/tree'
import { ImportsMap } from '../core/utils'
import type { ResolvedOptions } from '../options'
import { toStringLiteral, ts } from '../utils'
import type { ParamParserRegistry } from './generateParamParsers'
import { collectMissingParamParsers } from './generateParamParsers'
import { generateReplacedFilesWarnings } from './generateReplacedFilesWarnings'
import {
  generateRouteResolver,
  type PageComponentCodeGetter,
} from './generateRouteResolver'

/**
 * Options of {@link generateResolverModule}.
 */
export interface GenerateResolverModuleOptions {
  /**
   * `'dynamic'` exports a resolver that accepts routes at runtime.
   *
   * @default `'fixed'`
   */
  resolver?: ResolvedOptions['resolver']

  /**
   * Custom param parsers, e.g. `date` for `[when=date].vue`.
   */
  paramParsers?: ParamParserRegistry

  /**
   * Returns the code of the component of a view, or `undefined` to import the
   * file with the `importMode` of the tree.
   */
  pageComponent?: PageComponentCodeGetter
}

/**
 * Generates the module that exports the `resolver` of a route tree, for
 * `createRouter()` of `vue-router/experimental`, and a
 * `handleHotUpdate(router, callback?)` function that replaces the resolver on
 * HMR. Use it with a tree created with {@link createRouteTree}, after editing
 * it with `EditableTreeNode`.
 *
 * @param tree - route tree to generate the resolver for
 * @param options - options of the generated module
 *
 * @example
 * ```ts
 * const tree = createRouteTree({ caseSensitive: true })
 * tree.insert('users/[id]', '/app/pages/users/[id].vue')
 * const code = generateResolverModule(tree, { resolver: 'dynamic' })
 * ```
 */
export function generateResolverModule(
  tree: RouteTree,
  {
    resolver = tree.options.resolver,
    paramParsers = new Map(),
    pageComponent,
  }: GenerateResolverModuleOptions = {}
): string {
  const importsMap = new ImportsMap()
  const resolverCode = generateRouteResolver(
    tree.root,
    { ...tree.options, resolver },
    importsMap,
    paramParsers,
    pageComponent
  )

  let imports = importsMap.toString()
  if (imports) imports += '\n'

  const missingParsers = collectMissingParamParsers(tree.root, paramParsers)
  const missingParserErrors = missingParsers.length
    ? '\n' +
      missingParsers
        .map(
          ({ parser, routePath, filePaths }) =>
            `console.error(${toStringLiteral(`[vue-router] Parameter parser "${parser}" not found for route "${routePath}".${filePaths.length ? ` File: ${filePaths.join(', ')}` : ''}`)})`
        )
        .join('\n') +
      '\n'
    : ''

  return `${imports}${generateReplacedFilesWarnings(tree)}\n${missingParserErrors}${resolverCode}\n${generateResolverHMR(resolver === 'dynamic')}`
}

function generateResolverHMR(dynamicResolver: boolean) {
  return ts`
export function handleHotUpdate(_router, _hotUpdateCallback) {
  if (import.meta.hot) {
    import.meta.hot.data.router = _router
    import.meta.hot.data.router_hotUpdateCallback = _hotUpdateCallback
  }
}

if (import.meta.hot) {${
    dynamicResolver
      ? `
  const generatedRecords = new Set(resolver.getRoutes())`
      : ''
  }
  import.meta.hot.accept((mod) => {
    const router = import.meta.hot.data.router
    if (!router) {
      import.meta.hot.invalidate('[vue-router:HMR] Cannot replace the resolver because there is no active router. Reloading.')
      return
    }${
      dynamicResolver
        ? `
    // keep the routes added at runtime
    for (const record of resolver.getRoutes()) {
      if (!generatedRecords.has(record)) {
        // point to the new version of a page parent or alias
        for (const key of ['parent', 'aliasOf']) {
          const target = record[key]
          if (generatedRecords.has(target)) {
            record[key] = mod.resolver.getRoute(target.name) || target
          }
        }
        mod.resolver.addRoute(record)
      }
    }`
        : ''
    }
    router._hmrReplaceResolver(mod.resolver)
    // call the hotUpdateCallback for custom updates
    import.meta.hot.data.router_hotUpdateCallback?.(mod.resolver)
    const route = router.currentRoute.value
    router.replace({
      path: route.path,
      query: route.query,
      hash: route.hash,
      force: true
    })
  })
}`
}
