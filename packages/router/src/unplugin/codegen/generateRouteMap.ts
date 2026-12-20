import type { TreeNode, TreeNodeNamed } from '../core/tree'
import type { ParamParserRegistry } from './generateParamParsers'
import {
  generateParamsTypes,
  getParserEntry,
  getQueryParserTypeName,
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
    // only routes with a component and a name: `''` is no name, like `false`
    (node.hasComponents && node.isNamed()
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
      .filter(parser => getParserEntry(parser, paramParsers))
      .map(({ parser }) => getQueryParserTypeName(parser))
    const generateParamsType = (isLoose: boolean) => {
      const extract = isLoose
        ? '_ExtractQueryParserParamsRaw'
        : '_ExtractQueryParserParams'
      const parts = queryParsers.map(type => `${extract}<${type}>`)
      // the empty params type is only needed without query parsers
      if (params.length || !parts.length) {
        parts.unshift(
          EXPERIMENTAL_generateRouteParams(params, types, isLoose, paramParsers)
        )
      }
      return parts.join(' & ')
    }
    paramsTypes = [generateParamsType(true), generateParamsType(false)]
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
            // only routes with a component and a name: `''` is no name, like `false`
            if (childRoute.hasComponents && childRoute.isNamed()) {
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
