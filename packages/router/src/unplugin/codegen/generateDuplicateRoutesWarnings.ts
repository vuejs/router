import { parse } from 'pathe'
import { collectDuplicatedRoutes, type PrefixTree } from '../core/tree'
import { diagnostics } from '../diagnostics'
import { toStringLiteral } from '../utils'

const quoteList = (filePaths: string[]) =>
  filePaths.map(filePath => `"${filePath}"`).join(', ')

const DEFAULT_VIEW_SUFFIX = '@default'

const isParentFile = (filePath: string) => {
  const { name } = parse(filePath)
  return name === '_parent' || name.startsWith('_parent@')
}

const isExplicitDefaultFile = (filePath: string) => {
  const { name } = parse(filePath)
  return (
    name.length > DEFAULT_VIEW_SUFFIX.length &&
    name.endsWith(DEFAULT_VIEW_SUFFIX)
  )
}

/**
 * Explains the preferred syntax when a file is replaced by a `_parent` file or
 * by a plain file.
 */
function duplicateHint(selected: string[], replaced: string[]): string {
  const explicitDefaults = selected
    .concat(replaced)
    .filter(isExplicitDefaultFile)

  return [
    selected.some(isParentFile) &&
      replaced.some(file => !isParentFile(file)) &&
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
 * @param tree - prefix tree to scan
 *
 * @internal
 */
export function warnDuplicatedRoutes(tree: PrefixTree): void {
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
      hint: duplicateHint([...selected], replaced),
    })
  }
}

/**
 * Reports files that explicitly use the deprecated `@default` view suffix.
 *
 * @param tree - prefix tree to scan
 *
 * @internal
 */
export function warnDeprecatedDefaultViews(tree: PrefixTree): void {
  for (const filePath of tree.map.keys()) {
    if (isExplicitDefaultFile(filePath)) {
      diagnostics.VUE_ROUTER_B0033({ file: filePath })
    }
  }
}

/**
 * Generates runtime warnings for files that create the same route.
 *
 * @param tree - prefix tree to scan
 *
 * @internal
 */
export function generateDuplicatedRoutesWarnings(tree: PrefixTree): string {
  return collectDuplicatedRoutes(tree)
    .map(({ fullPath, files, replaced }) =>
      [
        `[vue-router] Conflicting files found for route "${fullPath}":`,
        ...files.map(file => `- ${file}`),
        ...replaced.map(file => `- ${file} (replaced, never used)`),
      ]
        .map(toStringLiteral)
        .join(', ')
    )
    .map(lines => `console.warn([${lines}].join('\\n'))`)
    .join('\n')
}
