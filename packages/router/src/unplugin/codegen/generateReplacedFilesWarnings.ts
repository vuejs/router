import { parse } from 'pathe'
import {
  collectReplacedFiles,
  type RouteTree,
  type TreeNode,
} from '../core/tree'
import { trimExtension } from '../core/utils'
import { resolveOverridableOption, type ResolvedOptions } from '../options'
import { diagnostics } from '../diagnostics'
import { toStringLiteral } from '../utils'

const quoteList = (filePaths: string[]) =>
  filePaths.map(filePath => `"${filePath}"`).join(', ')

const DEFAULT_VIEW_SUFFIX = '@default'

type RouteExtensionsResolver = (filePath: string) => string[]

/**
 * Creates a resolver returning the extensions to remove from a file name.
 * Route folders can override `extensions`, so each file must be normalized
 * with the extensions of the folder that contains it, like `asRoutePath()`
 * does.
 */
function createRouteExtensionsResolver(
  options: ResolvedOptions
): RouteExtensionsResolver {
  const folders = options.routesFolder
    .map(folder => ({
      prefix: folder.src.endsWith('/') ? folder.src : folder.src + '/',
      extensions: resolveOverridableOption(
        options.extensions,
        folder.extensions
      ),
    }))
    // nested folders must be matched before their parents
    .sort((a, b) => b.prefix.length - a.prefix.length)

  return filePath => {
    for (const folder of folders) {
      if (filePath.startsWith(folder.prefix)) return folder.extensions
    }

    // files can be inserted without a routes folder, e.g. with createRouteTree()
    return options.extensions
  }
}

/**
 * Returns the file name without the configured route extensions, matching the
 * route name computed by `asRoutePath()`.
 */
function getRouteFileName(
  filePath: string,
  getExtensions: RouteExtensionsResolver
): string {
  return trimExtension(parse(filePath).base, getExtensions(filePath))
}

const isParentFile = (
  filePath: string,
  getExtensions: RouteExtensionsResolver
) => {
  const name = getRouteFileName(filePath, getExtensions)
  return name === '_parent' || name.startsWith('_parent@')
}

const isExplicitDefaultFile = (
  filePath: string,
  getExtensions: RouteExtensionsResolver
) => {
  const name = getRouteFileName(filePath, getExtensions)
  return (
    name.length > DEFAULT_VIEW_SUFFIX.length &&
    name.endsWith(DEFAULT_VIEW_SUFFIX)
  )
}

/**
 * Explains the preferred syntax when a file is replaced by a `_parent` file or
 * by a plain file.
 */
function replacedFileHint(
  selected: string[],
  replaced: string[],
  getExtensions: RouteExtensionsResolver
): string {
  const explicitDefaults = selected
    .concat(replaced)
    .filter(filePath => isExplicitDefaultFile(filePath, getExtensions))

  return [
    selected.some(file => isParentFile(file, getExtensions)) &&
      replaced.some(file => !isParentFile(file, getExtensions)) &&
      'Defining both a "_parent" file and a sibling file for the same route is deprecated; keep only the "_parent" file. Removing a file leaves the route tree inconsistent until the dev server restarts.',
    explicitDefaults.length > 0 &&
      `The "@default" view suffix in ${quoteList(explicitDefaults)} is deprecated; use the plain file name instead.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Reports files replaced by another file in the same route at build time.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function warnReplacedFiles(tree: RouteTree): void {
  const getExtensions = createRouteExtensionsResolver(tree.options)
  for (const { fullPath, used, replaced } of collectReplacedFiles(tree)) {
    diagnostics.VUE_ROUTER_B0032({
      fullPath,
      replaced: quoteList(replaced),
      hint: replacedFileHint(used, replaced, getExtensions),
    })
  }
}

/**
 * Reports page files that end up at the same URL, usually because they are in
 * different route groups. Layouts and `path` overrides (also on an ancestor)
 * are skipped: they can share a URL on purpose.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function warnSameUrlPages(tree: RouteTree): void {
  // keyed by regexp: params with different patterns match different URLs
  const pagesByUrl = new Map<string, TreeNode[]>()
  for (const node of tree.getChildrenDeepSorted()) {
    if (node.children.size || !node.isMatchable() || hasPathOverride(node))
      continue
    pagesByUrl.set(node.regexp, [...(pagesByUrl.get(node.regexp) || []), node])
  }

  for (const nodes of pagesByUrl.values()) {
    if (nodes.length < 2) continue
    diagnostics.VUE_ROUTER_B0036({
      path: nodes[0]!.fullPath,
      files: quoteList(
        nodes.flatMap(node => [...node.value.components.values()])
      ),
    })
  }
}

/**
 * Whether the node or one of its ancestors sets its `path`, which makes the URL
 * intentional.
 */
function hasPathOverride(node: TreeNode | undefined): boolean {
  for (; node; node = node.parent) {
    if (node.value.overrides.path != null) return true
  }
  return false
}

/**
 * Reports names in `params.path` that are not params of their route. Call it
 * after `extendRoute()`, which can change the path.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function warnUnknownPathParams(tree: RouteTree): void {
  for (const node of tree.getChildrenDeepSorted()) {
    for (const paramName of node.value.unknownPathParamNames) {
      diagnostics.VUE_ROUTER_B0041({
        paramName,
        segment: node.value.rawSegment,
      })
    }
  }
}

/**
 * Reports files that explicitly use the deprecated `@default` view suffix.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function warnDeprecatedDefaultViews(tree: RouteTree): void {
  const getExtensions = createRouteExtensionsResolver(tree.options)
  for (const filePath of tree.files.keys()) {
    if (isExplicitDefaultFile(filePath, getExtensions)) {
      diagnostics.VUE_ROUTER_B0033({ file: filePath })
    }
  }
}

/**
 * Generates runtime warnings for files that create the same route.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function generateReplacedFilesWarnings(tree: RouteTree): string {
  return collectReplacedFiles(tree)
    .map(({ fullPath, replaced }) =>
      [
        `[vue-router] Conflicting files found for route "${fullPath}":`,
        ...replaced.map(file => `- ${file} (replaced, never used)`),
      ]
        .map(toStringLiteral)
        .join(', ')
    )
    .map(lines => `console.warn([${lines}].join('\\n'))`)
    .join('\n')
}
