import { getDefinePageImportId } from '../core/moduleConstants'
import type { TreeNode } from '../core/tree'
import type { ImportsMap } from '../core/utils'
import { type ResolvedOptions } from '../options'
import { encodeImportIdentifierPart, pad, toStringLiteral } from '../utils'

/**
 * Generate the route records for the given node.
 *
 * @param node - the node to generate the route record for
 * @param options - the options to use
 * @param importsMap - the imports map to fill and use
 * @param indent - the indent level
 * @returns the code of the routes as a string
 */
export function generateRouteRecords(
  node: TreeNode,
  options: ResolvedOptions,
  importsMap: ImportsMap,
  indent = 0
): string {
  if (node.isRoot()) {
    return `[
${node
  .getChildrenSorted()
  .map(child => generateRouteRecords(child, options, importsMap, indent + 1))
  .filter(Boolean)
  .join(',\n')}
]`
  }

  // skip subtrees without pages (e.g. lone `_parent.vue`) before adding imports
  if (
    !node.isMatchable() &&
    !Array.from(node.getChildrenDeep()).some(child => child.isMatchable())
  ) {
    return ''
  }

  const definePageDataList: string[] = []

  if (node.needsDefinePageImport) {
    for (const [name, filePath] of node.value.components) {
      if (!node.fileNeedsDefinePageImport(filePath)) continue
      const pageDataImport = `_definePage_${encodeImportIdentifierPart(name)}_${importsMap.size}`
      definePageDataList.push(pageDataImport)
      importsMap.addDefault(
        getDefinePageImportId(filePath, options._framework),
        pageDataImport
      )
    }

    // extra indent to add `_mergeRouteRecord()`
    if (definePageDataList.length > 0) {
      indent++
    }
  }

  const startIndent = pad(indent * 2)
  const indentStr = pad((indent + 1) * 2)

  // compute once since it's a getter
  const overrides = node.value.overrides

  // parent imports go before children's to keep `_page_N` indices stable
  const component = node.value.components.size
    ? generateRouteRecordComponent(
        node,
        indentStr,
        options.importMode,
        importsMap
      )
    : '/* no component */'
  const children = node
    .getChildrenSorted()
    .map(child => generateRouteRecords(child, options, importsMap, indent + 2))
    .filter(Boolean)

  // path
  const routeRecord = `${startIndent}{
${indentStr}path: ${toStringLiteral(node.path)},
${indentStr}${
    node.value.components.size
      ? node.isNamed()
        ? `name: ${toStringLiteral(node.name)},`
        : `/* no name */`
      : // node.name can still be false and we don't want that to result in string literal 'false'
        `/* internal name: ${typeof node.name === 'string' ? toStringLiteral(node.name) : node.name} */`
  }
${indentStr}${component}
${overrides.props != null ? indentStr + `props: ${overrides.props},\n` : ''}${
    overrides.alias != null
      ? indentStr + `alias: ${JSON.stringify(overrides.alias)},\n`
      : ''
  }${indentStr}${
    children.length > 0
      ? `children: [
${children.join(',\n')}
${indentStr}],`
      : '/* no children */'
  }${formatMeta(node, indentStr)}
${startIndent}}`

  if (definePageDataList.length > 0) {
    // remove one tab
    const mergeCallIndent = startIndent.slice(2)
    importsMap.add('vue-router/experimental', '_mergeRouteRecord')
    // Build-time edits, e.g. `addToMeta()`, are merged last so they always win
    // over the runtime `definePage()` values, whatever their shape.
    const edits = node.value.edits
    const mergeList = edits
      ? [...definePageDataList, JSON.stringify(edits)]
      : definePageDataList
    return `${mergeCallIndent}_mergeRouteRecord(
${routeRecord},
${mergeList.map(s => startIndent + s).join(',\n')}
${mergeCallIndent})`
  }

  return routeRecord
}

function generateRouteRecordComponent(
  node: TreeNode,
  indentStr: string,
  importMode: ResolvedOptions['importMode'],
  importsMap: ImportsMap
): string {
  const files = Array.from(node.value.components)
  const isDefaultExport = files.length === 1 && files[0]![0] === 'default'
  return isDefaultExport
    ? `component: ${generatePageImport(files[0]![1], importMode, importsMap)},`
    : // files has at least one entry
      `components: {
${files
  .map(
    ([key, path]) =>
      `${indentStr + '  '}${toStringLiteral(key)}: ${generatePageImport(path, importMode, importsMap)}`
  )
  .join(',\n')}
${indentStr}},`
}

/**
 * Generate the import (dynamic or static) for the given filepath. If the filepath is a static import, add it to the importsMap.
 *
 * @param filepath - the filepath to the file
 * @param importMode - the import mode to use
 * @param importsMap - the import list to fill
 * @returns
 */
export function generatePageImport(
  filepath: string,
  importMode: ResolvedOptions['importMode'],
  importsMap: ImportsMap
) {
  const mode =
    typeof importMode === 'function' ? importMode(filepath) : importMode
  if (mode === 'async') {
    return `() => import(${toStringLiteral(filepath)})`
  }
  // mode === 'sync'
  // return the name of the import e.g. `_page_0` for `import _page_0 from '...'`
  const existingEntry = importsMap
    .getImportList(filepath)
    .find(entry => entry.name === 'default')
  if (existingEntry) {
    return existingEntry.as
  }
  const importName = `_page_${importsMap.size}`
  importsMap.addDefault(filepath, importName)
  return importName
}

export function formatMeta(node: TreeNode, indent: string): string {
  const { meta } = node
  return Object.keys(meta).length
    ? `\n${indent}meta: ${JSON.stringify(meta, null, 2).replaceAll('\n', '\n' + indent)},`
    : ''
}
