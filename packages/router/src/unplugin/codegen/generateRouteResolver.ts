import { getDefinePageImportId } from '../core/moduleConstants'
import { createRootTreeNode, TreeNode } from '../core/tree'
import { joinPath, type ImportsMap } from '../core/utils'
import { isTreeQueryParam, type TreePathParam } from '../core/treeNodeValue'
import { type ResolvedOptions } from '../options'
import {
  encodeImportIdentifierPart,
  isAbsolutePath,
  toStringLiteral,
  ts,
} from '../utils'
import type { ParamParserRegistry } from './generateParamParsers'
import {
  generatePathParamsOptions,
  generateParamParserOptions,
  generateParamParserDeclarations,
  collectUsedParamParserNames,
  getQueryParserVarName,
  isQueryParser,
} from './generateParamParsers'
import { generatePageImport, formatMeta } from './generateRouteRecords'
import { diagnostics } from '../diagnostics'
import { comparePathScore } from '../../experimental/route-resolver/matchers/path-score'

interface GenerateRouteResolverState {
  id: number
  matchableRecords: {
    path: string
    varName: string
    score: number[][]
  }[]
}

const ROUTE_RECORD_VAR_PREFIX = '__route_'

/**
 * Returns the code of the component of a view, e.g. `() => import('./page.vue')`,
 * or `undefined` to use the default one.
 *
 * @param filePath - file path of the view
 * @param viewName - name of the view, e.g. `default`
 * @param node - tree node that renders the view
 */
export type PageComponentCodeGetter = (
  filePath: string,
  viewName: string,
  node: TreeNode
) => string | undefined

/**
 * An alias path of an ancestor. Descendants get a copy of their record under it.
 */
interface AliasParent {
  /** node with the path of the ancestor in this alias */
  pathNode: TreeNode
  /** nearest record in this alias */
  parentVar: string | null | undefined
  /** nearest record with a path in this alias */
  pathParent: PathParent | undefined
}

/**
 * A record with a path and its node.
 */
interface PathParent {
  varName: string
  node: TreeNode
}

export function generateRouteResolver(
  tree: TreeNode,
  options: ResolvedOptions,
  importsMap: ImportsMap,
  paramParsersMap: ParamParserRegistry,
  pageComponent?: PageComponentCodeGetter
): string {
  const state: GenerateRouteResolverState = { id: 0, matchableRecords: [] }
  const records = tree.getChildrenSorted().map(node =>
    generateRouteRecord({
      node,
      parentVar: null,
      state,
      options,
      importsMap,
      paramParsersMap,
      pageComponent,
    })
  )

  const dynamicResolver = options.resolver === 'dynamic'
  const createResolver = dynamicResolver
    ? 'createDynamicResolver'
    : 'createFixedResolver'
  importsMap.add('vue-router/experimental', createResolver)
  importsMap.add('vue-router/experimental', 'MatcherPatternPathStatic')
  importsMap.add('vue-router/experimental', 'MatcherPatternPathDynamic')
  importsMap.add('vue-router/experimental', 'normalizeRouteRecord')

  // only the parsers referenced by a route, so unused parser files don't get
  // pulled into the bundle
  const { imports: parserImports, code: normalizedDeclarations } =
    generateParamParserDeclarations(
      paramParsersMap,
      collectUsedParamParserNames(tree)
    )
  for (const { from, name, as } of parserImports) {
    importsMap.add(from, { name, as })
  }

  return ts`
${normalizedDeclarations ? normalizedDeclarations + '\n\n' : ''}${records.join('\n\n')}

export const resolver = ${createResolver}([
${state.matchableRecords
  .sort(
    (a, b) =>
      comparePathScore(a.score, b.score) ||
      // fallback to sorting by path depth to ensure consistent order between routes with the same score
      b.path.split('/').filter(Boolean).length -
        a.path.split('/').filter(Boolean).length
  )
  .map(
    ({ varName, path }) =>
      `  ${varName},  ${' '.repeat(String(state.id).length - varName.length + ROUTE_RECORD_VAR_PREFIX.length)}// ${path}`
  )
  .join('\n')}
]${dynamicResolver ? generateClassicPathOptions(options) : ''})
`
}

/**
 * Generates the options of `createDynamicResolver()` so string paths added at
 * runtime match like the generated ones.
 */
function generateClassicPathOptions({
  caseSensitive,
  trailingSlash,
}: ResolvedOptions): string {
  const entries = [
    caseSensitive && 'caseSensitive: true',
    trailingSlash !== 'never' &&
      `trailingSlash: ${toStringLiteral(trailingSlash)}`,
  ].filter(Boolean)
  return entries.length ? `, { ${entries.join(', ')} }` : ''
}

/**
 * Generates the route record in the format expected by the static resolver.
 */
export function generateRouteRecord({
  node,
  parentVar,
  state,
  options,
  importsMap,
  paramParsersMap,
  pageComponent,
  aliasParents = [],
  pathParent,
}: {
  node: TreeNode
  parentVar: string | null | undefined
  aliasParents?: AliasParent[]
  /** nearest record with a path, can be above `parentVar` */
  pathParent?: PathParent
  state: GenerateRouteResolverState
  options: ResolvedOptions
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
  pageComponent?: PageComponentCodeGetter
}): string {
  const isMatchable = node.isMatchable()

  const queryProperty = generateRouteRecordQuery({
    node,
    importsMap,
    paramParsersMap,
  })

  // skip pass-through routes with nothing for children to inherit (hash is not inherited)
  const shouldSkipNode =
    !node.hasComponents && !Object.keys(node.meta).length && !queryProperty

  let varName: string | null = null
  let recordDeclaration = ''

  // Handle definePage imports
  const definePageDataList: Array<[viewName: string, importName: string]> = []
  if (node.needsDefinePageImport) {
    for (const [name, filePath] of node.value.components) {
      if (!node.fileNeedsDefinePageImport(filePath)) continue
      const pageDataImport = `_definePage_${encodeImportIdentifierPart(name)}_${importsMap.size}`
      definePageDataList.push([name, pageDataImport])
      importsMap.addDefault(
        getDefinePageImportId(filePath, options._framework),
        pageDataImport
      )
    }
  }

  if (!shouldSkipNode) {
    varName = `${ROUTE_RECORD_VAR_PREFIX}${state.id++}`

    let recordName: string
    const recordComponents = generateRouteRecordComponent(
      node,
      '  ',
      options.importMode,
      importsMap,
      pageComponent
    )

    if (isMatchable) {
      state.matchableRecords.push({
        path: node.fullPath,
        varName,
        score: node.score,
      })
      warnGroupFileWithSamePathChildren(node)
      recordName = `name: ${toStringLiteral(node.name)},`
    } else {
      recordName = node.name
        ? `/* (internal) name: ${toStringLiteral(node.name)} */`
        : `/* (removed) name: false */`
    }

    const hashProperty = generateRouteRecordHash({
      node,
      importsMap,
      paramParsersMap,
    })
    const routeRecordObject = `{
  ${recordName}
  ${generateRouteRecordPath({ node, importsMap, paramParsersMap, parentVar: pathParent?.varName, parentNode: pathParent?.node })}${
    queryProperty ? `\n  ${queryProperty}` : ''
  }${hashProperty ? `\n  ${hashProperty}` : ''}${formatMeta(node, '  ')}
  ${recordComponents}${generateRouteRecordProps(node)}${parentVar ? `\n  parent: ${parentVar},` : ''}
}`

    recordDeclaration =
      definePageDataList.length > 0
        ? `
const ${varName} = normalizeRouteRecord(
  ${generateRouteRecordMerge(routeRecordObject, definePageDataList, importsMap, node.value.edits)}
)
`
        : `
const ${varName} = normalizeRouteRecord(${routeRecordObject})
`
            .trim()
            .split('\n')
            // remove empty lines
            .filter(l => l.trimStart().length > 0)
            .join('\n')
  }

  let aliasDeclarations = ''
  const childAliasParents: AliasParent[] = []
  const addAlias = (pathNode: TreeNode, aliasParent?: AliasParent) => {
    let aliasParentVar = aliasParent ? aliasParent.parentVar : parentVar
    let aliasPathParent = aliasParent ? aliasParent.pathParent : pathParent
    if (varName) {
      const aliasVarName = `${ROUTE_RECORD_VAR_PREFIX}${state.id++}`
      // groups have no path
      const aliasPath = node.hasComponents
        ? `\n  ${
            aliasPathParent?.node.regexp === pathNode.regexp
              ? `path: ${aliasPathParent.varName}.path,`
              : // alias paths have no parser syntax
                generatePathCode(
                  pathNode,
                  importsMap,
                  paramParsersMap,
                  node.pathParams
                )
          }`
        : ''
      aliasDeclarations += `
const ${aliasVarName} = normalizeRouteRecord({
  ...${varName},${aliasPath}${aliasParent?.parentVar ? `\n  parent: ${aliasParent.parentVar},` : ''}
  aliasOf: ${varName},
})`
      if (isMatchable) {
        state.matchableRecords.push({
          path: pathNode.fullPath,
          varName: aliasVarName,
          score: pathNode.score,
        })
      }
      aliasParentVar = aliasVarName
      if (node.hasComponents) {
        aliasPathParent = { varName: aliasVarName, node: pathNode }
      }
    }
    childAliasParents.push({
      pathNode,
      parentVar: aliasParentVar,
      pathParent: aliasPathParent,
    })
  }
  const createAliasNode = (alias: string, parent: TreeNode | undefined) => {
    const isAbsolute = isAbsolutePath(alias)
    return new TreeNode(
      options,
      isAbsolute ? alias.slice(1) : alias,
      isAbsolute ? createRootTreeNode(options) : parent,
      { ...options.pathParser, format: 'path' }
    )
  }

  // this node under each alias of its ancestors
  for (const aliasParent of aliasParents) {
    addAlias(node.copyUnder(aliasParent.pathNode), aliasParent)
  }
  // the aliases of this node, relative ones also under each alias of its ancestors
  for (const alias of node.value.alias) {
    addAlias(createAliasNode(alias, node.parent))
    if (!isAbsolutePath(alias)) {
      for (const aliasParent of aliasParents) {
        addAlias(createAliasNode(alias, aliasParent.pathNode), aliasParent)
      }
    }
  }

  const children = node.getChildrenSorted().map(child =>
    generateRouteRecord({
      node: child,
      // If we skipped this node, pass the parent var from above, otherwise use our var
      parentVar: shouldSkipNode ? parentVar : varName,
      state,
      options,
      importsMap,
      paramParsersMap,
      pageComponent,
      aliasParents: childAliasParents,
      pathParent:
        varName && node.hasComponents ? { varName, node } : pathParent,
    })
  )
  return (
    recordDeclaration +
    aliasDeclarations +
    (children.length
      ? (recordDeclaration || aliasDeclarations ? '\n' : '') +
        children.join('\n')
      : '')
  )
}

/**
 * A matchable pathless group file and its matchable children with the same
 * path have no defined order. The group file should be a `_parent` file.
 */
function warnGroupFileWithSamePathChildren(node: TreeNode) {
  if (!node.value.isGroup() || node.value.overrides.path != null) return

  const childFilePaths = Array.from(node.getChildrenDeep())
    .filter(child => child.isMatchable() && child.fullPath === node.fullPath)
    .flatMap(child => Array.from(child.value.components.values()))
  if (!childFilePaths.length) return

  diagnostics.VUE_ROUTER_B0026({
    path: node.fullPath,
    filePath: Array.from(node.value.components.values()).join('", "'),
    childFilePaths: childFilePaths.map(filePath => `"${filePath}"`).join(', '),
    group: node.value.rawSegment,
  })
}

function generateRouteRecordComponent(
  node: TreeNode,
  indentStr: string,
  importMode: ResolvedOptions['importMode'],
  importsMap: ImportsMap,
  pageComponent?: PageComponentCodeGetter
): string {
  // avoid generating an empty components object
  if (!node.hasComponents) {
    return ''
  }

  const files = Array.from(node.value.components)
  return `components: {
${files
  .map(
    ([key, path]) =>
      `${indentStr + '  '}${toStringLiteral(key)}: ${pageComponent?.(path, key, node) ?? generatePageImport(path, importMode, importsMap)}`
  )
  .join(',\n')}
${indentStr}},`
}

/**
 * Generates the `new MatcherPatternPath*()` expression of a TreeNode.
 *
 * @param parserParams - params to take the parsers from, by name
 */
export function generatePathMatcher(
  node: TreeNode,
  importsMap: ImportsMap,
  paramParsersMap: ParamParserRegistry,
  parserParams?: TreePathParam[]
): string {
  const { trailingSlash } = node.options
  if (node.isDynamicPath) {
    return `new MatcherPatternPathDynamic(
    ${node.regexp},
    ${generatePathParamsOptions(node.pathParams, importsMap, paramParsersMap, parserParams)},
    ${JSON.stringify(node.matcherPatternPathDynamicParts)},
    ${node.endsWithSplat || trailingSlash === 'ignore' ? 'null,' : trailingSlash === 'always' ? 'true,' : '/* trailingSlash */'}
  )`
  } else {
    // unlike `fullPath`, the parts have no escapes, e.g. `\:`
    const path =
      '/' +
      node.matcherPatternPathDynamicParts
        .map(part => (Array.isArray(part) ? part.join('') : part))
        .join('/')
    // case and trailing slash do not matter for the root path
    const isRoot = node.fullPath === '/'
    const args = [
      toStringLiteral(trailingSlash === 'always' ? joinPath(path, '/') : path),
      String(!isRoot && !node.options.caseSensitive),
      !isRoot && trailingSlash === 'ignore' ? 'null' : 'false',
    ]
    // omit trailing default args to keep the generated code small
    while (args.length > 1 && args.at(-1) === 'false') args.pop()
    return `new MatcherPatternPathStatic(${args.join(', ')})`
  }
}

/**
 * Generates the dynamic/static `path: ...` property from a TreeNode.
 */
function generatePathCode(
  node: TreeNode,
  importsMap: ImportsMap,
  paramParsersMap: ParamParserRegistry,
  parserParams?: TreePathParam[]
): string {
  return `path: ${generatePathMatcher(node, importsMap, paramParsersMap, parserParams)},`
}

/**
 * Generates the `path` property of a route record for the static resolver.
 */
export function generateRouteRecordPath({
  node,
  importsMap,
  paramParsersMap,
  parentVar,
  parentNode,
}: {
  node: TreeNode
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
  /** nearest record with a path */
  parentVar?: string | null | undefined
  parentNode?: TreeNode | null | undefined
}) {
  // pass-through records are never matched
  if (!node.hasComponents) {
    return ''
  }

  // reuse the parent path matcher if it's exactly the same
  // this allows defining index pages and letting the router
  // recognize them by just checking the recorde.path === record.parent.path
  // it's used for active route matching
  if (parentVar && parentNode && node.regexp === parentNode.regexp) {
    return `path: ${parentVar}.path,`
  }

  return generatePathCode(node, importsMap, paramParsersMap)
}

/**
 * Generates the `query` property of a route record for the static resolver.
 */
export function generateRouteRecordQuery(options: {
  node: TreeNode
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
}): string {
  const matchers = generateQueryMatchers(options)
  return matchers && `query: ${matchers},`
}

/**
 * Generates the array of query param matchers of a node, or `''` without
 * query params.
 */
export function generateQueryMatchers({
  node,
  importsMap,
  paramParsersMap,
}: {
  node: TreeNode
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
}) {
  // each record only declares its own query params: the resolver matches the
  // whole chain of records and merges them in this order
  const queryMatchers = node.value.queryMatchers.filter(
    matcher =>
      matcher.type === 'query' || isQueryParser(matcher.parser, paramParsersMap)
  )
  if (queryMatchers.length === 0) {
    return ''
  }

  if (queryMatchers.some(isTreeQueryParam)) {
    importsMap.add('vue-router/experimental', 'MatcherPatternQueryParam')
  }

  return `[
${queryMatchers
  .map(param => {
    if (param.type === 'query-parser') {
      return `    ${getQueryParserVarName(param.parser)}`
    }

    const parserOptions = generateParamParserOptions(
      param,
      importsMap,
      paramParsersMap
    )

    // raw parsers receive the URL value as-is, so force array format to
    // guarantee they see the full set of values for the key.
    const isRawParser = !!(
      param.parser && paramParsersMap.get(param.parser)?.isRaw
    )
    const invalidFormatWarn =
      isRawParser &&
      param.format === 'value' &&
      `console.warn(${toStringLiteral(`Query param "${param.paramName}" in route "${node.fullPath}" uses raw param parser "${param.parser}" but specifies \`format: 'value'\`. The format is ignored because raw parsers always receive the array form. Set it to 'array' to silence the warning.`)}) ||`

    const format = isRawParser ? 'array' : param.format || 'value'

    const args = [
      toStringLiteral(param.paramName),
      // TODO: allow param.queryKey
      toStringLiteral(param.paramName),
      toStringLiteral(format),
    ]

    if (parserOptions || param.defaultValue !== undefined || param.required) {
      args.push(parserOptions || '{}')
    }

    if (param.defaultValue !== undefined || param.required) {
      args.push(param.defaultValue || 'undefined')
    }

    // we can strip any non true value to save bytes
    if (param.required) {
      args.push(String(param.required))
    }

    return `    ${invalidFormatWarn || ''}new MatcherPatternQueryParam(${args.join(', ')})`
  })
  .join(',\n')}
  ]`
}

/**
 * Generates the static `props` of the views of a node, e.g.
 * `props: { default: true },`, or `''` if no view has static props.
 */
function generateRouteRecordProps(node: TreeNode): string {
  const { props } = node.value.overrides
  if (props != null && typeof props !== 'boolean') {
    diagnostics.VUE_ROUTER_B0038({ path: node.fullPath })
  }
  const entries = Object.entries(node.props)
  return entries.length
    ? `\n  props: { ${entries.map(([view, value]) => `${toStringLiteral(view)}: ${value}`).join(', ')} },`
    : ''
}

/**
 * Generates a merge call for route records with definePage data in the experimental resolver format.
 */
function generateRouteRecordMerge(
  routeRecordObject: string,
  definePageDataList: Array<[viewName: string, importName: string]>,
  importsMap: ImportsMap,
  edits: TreeNode['value']['edits']
): string {
  if (definePageDataList.length === 0) {
    return routeRecordObject
  }

  importsMap.add('vue-router/experimental', '_mergeRouteRecordViews')

  // Re-indent the route object to be 4 spaces (2 levels from normalizeRouteRecord)
  const indentedRouteObject = routeRecordObject
    .split('\n')
    .map(line => {
      return line && `    ${line}`
    })
    .join('\n')

  return `_mergeRouteRecordViews(
${indentedRouteObject},
    {
${definePageDataList
  .map(([viewName, name]) => `      ${toStringLiteral(viewName)}: ${name},`)
  .join('\n')}
    }${edits ? `,\n    ${JSON.stringify(edits)}` : ''}
  )`
}

export function generateRouteRecordHash(options: {
  node: TreeNode
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
}): string {
  const matcher = generateHashMatcher(options)
  return matcher && `hash: ${matcher},`
}

/**
 * Generates the hash param matcher of a node, or `''` without a hash param.
 */
export function generateHashMatcher({
  node,
  importsMap,
  paramParsersMap,
}: {
  node: TreeNode
  importsMap: ImportsMap
  paramParsersMap: ParamParserRegistry
}): string {
  const param = node.value.hashParams[0]
  if (!param) return ''

  importsMap.add('vue-router/experimental', 'MatcherPatternHashParam')
  const parser = generateParamParserOptions(param, importsMap, paramParsersMap)
  const args = [toStringLiteral(param.paramName)]
  if (parser || param.defaultValue !== undefined || param.required) {
    args.push(parser || '{}')
  }
  if (param.defaultValue !== undefined || param.required) {
    args.push(param.defaultValue ?? 'undefined')
  }
  if (param.required) args.push('true')
  return `new MatcherPatternHashParam(${args.join(', ')})`
}
