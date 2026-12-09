import type { TreeNode } from '../core/tree'
import { isAbsolutePath, toStringLiteral } from '../utils'

/**
 * Generates runtime warnings for aliases that are not absolute paths.
 *
 * @param tree - root node of the route tree to scan
 *
 * @internal
 */
export function generateAliasWarnings(tree: TreeNode): string {
  const warnings: string[] = []

  for (const node of tree.getChildrenDeepSorted()) {
    for (const alias of node.value.alias) {
      if (!isAbsolutePath(alias)) {
        warnings.push(
          `console.warn(${toStringLiteral(`[vue-router] Alias "${alias}" for route "${node.value.fullPath}" must be absolute (start with "/"). Relative aliases are not supported in file-based routing.`)})`
        )
      }
    }
  }

  return warnings.join('\n')
}
