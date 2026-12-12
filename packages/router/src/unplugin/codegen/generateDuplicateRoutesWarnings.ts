import { parse, relative } from 'pathe'
import { collectDuplicatedRoutes, type RouteTree } from '../core/tree'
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
function duplicateHint(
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
 * Reports files that create the same route at build time.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function warnDuplicatedRoutes(tree: RouteTree): void {
  const getExtensions = createRouteExtensionsResolver(tree.options)
  for (const { fullPath, files, replaced } of collectDuplicatedRoutes(tree)) {
    // files that are actually used by the route, including the ones that
    // replaced a sibling file in the same node
    const selected = new Set(files)
    for (const filePath of replaced) {
      tree.getChild(filePath)?.value.components.forEach(component => {
        selected.add(component)
      })
    }

    diagnostics.VUE_ROUTER_B0032({
      fullPath,
      files: quoteList(files),
      replaced: quoteList(replaced),
      hint: duplicateHint([...selected], replaced, getExtensions),
    })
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
 * Generates runtime warnings for files that create the same route. File paths
 * are relative to the root because the warnings stay in production builds.
 *
 * @param tree - route tree to scan
 *
 * @internal
 */
export function generateDuplicatedRoutesWarnings(tree: RouteTree): string {
  const toRelative = (file: string) => relative(tree.options.root, file)
  return collectDuplicatedRoutes(tree)
    .map(({ fullPath, files, replaced }) =>
      [
        `[vue-router] Conflicting files found for route "${fullPath}":`,
        ...files.map(file => `- ${toRelative(file)}`),
        ...replaced.map(file => `- ${toRelative(file)} (replaced, never used)`),
      ]
        .map(toStringLiteral)
        .join(', ')
    )
    .map(lines => `console.warn([${lines}].join('\\n'))`)
    .join('\n')
}
