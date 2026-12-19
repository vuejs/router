import type { TreeNode, TreeNodeNamed } from '../core/tree'
import type { ParamParserRegistry } from './generateParamParsers'
import {
  generateParamsTypes,
  getQueryParserTypeName,
  isQueryParser,
} from './generateParamParsers'
import {
  EXPERIMENTAL_generateRouteParams,
  generateRouteParams,
  normalizeParamsForTypes,
} from './generateRouteParams'
import { pad, formatMultilineUnion, toStringLiteral } from '../utils'

/**
 * @param paramParsers - enables the types of parsers, query params, and hash
 * params. Without it, only path params have types.
 */
export function generateRouteNamedMap(
  node: TreeNode,
  paramParsers?: ParamParserRegistry
): string {
  if (node.isRoot()) {
    return `export interface RouteNamedMap {
${node
  .getChildrenSorted()
  .map(n => generateRouteNamedMap(n, paramParsers))
  .join('')}}`
  }

  return (
    // if the node has a filePath, it's a component, it has a routeName and it should be referenced in the RouteNamedMap
    // otherwise it should be skipped to avoid navigating to a route that doesn't render anything
    (node.value.components.size && node.isNamed()
      ? pad(
          2,
          `${toStringLiteral(node.name)}: ${generateRouteRecordInfo(node, paramParsers)},\n`
        )
      : '') +
    (node.children.size > 0
      ? node
          .getChildrenSorted()
          .map(n => generateRouteNamedMap(n, paramParsers))
          .join('\n')
      : '')
  )
}

/**
 * Adds the params of query parsers to the type of the other params.
 */
function withQueryParsersParams(paramsType: string, queryParsers: string[]) {
  if (!queryParsers.length) return paramsType
  return (
    paramsType === 'Record<never, never>'
      ? queryParsers
      : [paramsType, ...queryParsers]
  ).join(' & ')
}

export function generateRouteRecordInfo(
  node: TreeNodeNamed,
  paramParsers?: ParamParserRegistry
): string {
  // only the experimental version handles query params and param parsers, the
  // other one only handles path params. Both normalize once so unnamed params
  // are reported once per route instead of once per generated type
  let paramsTypes: [raw: string, normalized: string]
  if (paramParsers) {
    const params = normalizeParamsForTypes(node, node.params)
    const types = generateParamsTypes(params, paramParsers)
    const queryParsers = node.queryParsers
      .filter(({ parser }) => isQueryParser(parser, paramParsers))
      .map(({ parser }) => getQueryParserTypeName(parser))
    paramsTypes = [
      withQueryParsersParams(
        EXPERIMENTAL_generateRouteParams(params, types, true, paramParsers),
        queryParsers.map(type => `_ExtractQueryParserParamsRaw<${type}>`)
      ),
      withQueryParsersParams(
        EXPERIMENTAL_generateRouteParams(params, types, false, paramParsers),
        queryParsers.map(type => `_ExtractQueryParserParams<${type}>`)
      ),
    ]
  } else {
    const pathParams = normalizeParamsForTypes(node, node.pathParams)
    paramsTypes = [
      generateRouteParams(pathParams, true),
      generateRouteParams(pathParams, false),
    ]
  }

  const typeParams = [
    toStringLiteral(node.name),
    toStringLiteral(node.fullPath),
    ...paramsTypes,
  ]

  const childRouteNames: string[] =
    node.children.size > 0
      ? // TODO: remove Array.from() once Node 20 support is dropped
        Array.from(node.getChildrenDeep())
          // skip routes that are not added to the types
          .reduce<string[]>((acc, childRoute) => {
            if (childRoute.value.components.size && childRoute.isNamed()) {
              acc.push(childRoute.name)
            }
            return acc
          }, [])
          .sort()
      : []

  typeParams.push(formatMultilineUnion(childRouteNames.map(toStringLiteral), 4))

  return `RouteRecordInfo<
${typeParams.map(line => pad(4, line)).join(',\n')}
  >`
}
