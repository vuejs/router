import { collectDuplicatedRoutes, type PrefixTree } from '../core/tree'
import { diagnostics } from '../diagnostics'
import { toStringLiteral } from '../utils'

const quoteList = (filePaths: string[]) =>
  filePaths.map(filePath => `"${filePath}"`).join(', ')

/**
 * Reports files that create the same route at build time.
 *
 * @param tree - prefix tree to scan
 *
 * @internal
 */
export function warnDuplicatedRoutes(tree: PrefixTree): void {
  for (const {
    fullPath,
    matched,
    shadowed,
    replaced,
  } of collectDuplicatedRoutes(tree)) {
    diagnostics.VUE_ROUTER_B0032({
      fullPath,
      matched: quoteList(matched),
      shadowed: quoteList(shadowed),
      replaced: quoteList(replaced),
    })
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
    .map(({ fullPath, matched, shadowed, replaced }) =>
      [
        `[vue-router] Conflicting files found for route "${fullPath}":`,
        ...matched.map(file => `- ${file} (matched)`),
        ...shadowed.map(file => `- ${file} (shadowed, never matched by URL)`),
        ...replaced.map(file => `- ${file} (replaced, never used)`),
      ]
        .map(toStringLiteral)
        .join(', ')
    )
    .map(lines => `console.warn([${lines}].join('\\n'))`)
    .join('\n')
}
