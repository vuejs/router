import {
  createRouteTree,
  createRootTreeNode,
  type TreeNode,
} from '../core/tree'
import { ImportsMap } from '../core/utils'
import { resolveOptions, type Options } from '../options'
import { diagnostics } from '../diagnostics'
import {
  NATIVE_PARAM_PARSERS,
  getParamParserEntry,
  isQueryParser,
  type ParamParserRegistry,
} from './generateParamParsers'
import {
  generateHashMatcher,
  generatePathMatcher,
  generateQueryMatchers,
} from './generateRouteResolver'
import type { TreeParam, TreeQueryParser } from '../core/treeNodeValue'

/**
 * Options of {@link compileStringPathMatcher}.
 */
export interface CompileStringPathMatcherOptions
  extends
    Pick<Options, 'caseSensitive' | 'trailingSlash'>,
    CompileParamParsersOptions {
  /**
   * Node to take the param parsers from, by param name. The string syntax has
   * no param parsers. Use it to compile an alias of a page and keep the param
   * parsers of its file name, e.g. `/people/:id` for `users/[id=int]`.
   */
  parsersFrom?: TreeNode
}

/**
 * Options of {@link compileFilePathMatcher}.
 */
export interface CompileFilePathMatcherOptions extends Pick<
  Options,
  'caseSensitive' | 'trailingSlash' | 'pathParser'
> {}

/**
 * Param parser options of {@link compileTreeNodeMatcher},
 * {@link compileFilePathMatcher}, and {@link compileStringPathMatcher}.
 */
export interface CompileParamParsersOptions {
  /**
   * Custom param parsers. Declare the parsers used by the compiled matchers
   * with `generateParamParserDeclarations()`.
   */
  paramParsers?: ParamParserRegistry
}

/**
 * Path matcher compiled by {@link compileFilePathMatcher} or
 * {@link compileStringPathMatcher}.
 */
export interface CompiledPathMatcher {
  /**
   * Expression that creates the path matcher, e.g.
   * `new MatcherPatternPathStatic('/about', true)`.
   */
  code: string

  /**
   * Names used in {@link code}. Import them from `vue-router/experimental`.
   */
  imports: string[]

  /**
   * Params of the path, in order.
   */
  params: Array<{ name: string; optional: boolean; repeatable: boolean }>

  /**
   * Score of the path. Sort paths with {@link comparePathScore}.
   */
  score: number[][]

  /**
   * Keys of the custom param parsers and query parsers used in {@link code},
   * without duplicates. Pass them to `generateParamParserDeclarations()`.
   */
  paramParsers: string[]
}

/**
 * Compiles a path in the file syntax (e.g. `users/[id=int]/[[tab]]`) into the
 * code of a path matcher for `createFixedResolver()`. This is the syntax of
 * the files in the pages folder, without the extension. Prefer it to
 * {@link compileStringPathMatcher}: it supports param parsers. Use it to
 * generate a resolver from routes that do not come from files.
 *
 * @param path - path of the route, relative to the pages folder
 * @param options - same as the options of the plugin, plus the custom param
 * parsers
 */
export function compileFilePathMatcher(
  path: string,
  {
    paramParsers,
    ...options
  }: CompileFilePathMatcherOptions & CompileParamParsersOptions = {}
): CompiledPathMatcher {
  const node = createRouteTree(options).insert(path.replace(/^\//, ''), path)
  return compileTreeNodeMatcher(node, { paramParsers })
}

/**
 * Compiles the path of a node of a route tree, e.g. from
 * {@link createRouteTree}, into the code of a path matcher for
 * `createFixedResolver()`. It uses the `caseSensitive` and `trailingSlash`
 * options of the tree.
 *
 * @param node - node of the route
 * @param options - custom param parsers
 */
export function compileTreeNodeMatcher(
  node: TreeNode,
  { paramParsers }: CompileParamParsersOptions = {}
): CompiledPathMatcher {
  warnUnknownParamParsers(node, node.pathParams, paramParsers)
  return compileNode(node, paramParsers)
}

/**
 * Query or hash matcher compiled by {@link compileQueryMatcher} or
 * {@link compileHashMatcher}.
 */
export interface CompiledParamMatcher {
  /**
   * Expression that creates the matcher, e.g.
   * `[new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT)]`.
   */
  code: string

  /**
   * Names used in {@link code}. Import them from `vue-router/experimental`.
   */
  imports: string[]

  /**
   * Keys of the custom param parsers used in {@link code}, without duplicates.
   * Pass them to `generateParamParserDeclarations()`.
   */
  paramParsers: string[]
}

/**
 * Compiles the query params and query parsers of a node, e.g. declared with
 * `EditableTreeNode.addParams()`, into the code of the `query` matchers of a
 * record for `createFixedResolver()`. Only the params of the node itself: the
 * resolver merges the params of the parent records.
 *
 * @param node - node of the route
 * @param options - custom param parsers
 * @returns `undefined` if the node has no query params
 */
export function compileQueryMatcher(
  node: TreeNode,
  options?: CompileParamParsersOptions
): CompiledParamMatcher | undefined {
  return compileParamMatcher(
    node,
    node.value.queryMatchers,
    generateQueryMatchers,
    options
  )
}

/**
 * Compiles the hash param of a node, e.g. declared with
 * `EditableTreeNode.addParams()`, into the code of the `hash` matcher of a
 * record for `createFixedResolver()`.
 *
 * @param node - node of the route
 * @param options - custom param parsers
 * @returns `undefined` if the node has no hash param
 */
export function compileHashMatcher(
  node: TreeNode,
  options?: CompileParamParsersOptions
): CompiledParamMatcher | undefined {
  return compileParamMatcher(
    node,
    node.value.hashParams.slice(0, 1),
    generateHashMatcher,
    options
  )
}

function compileParamMatcher(
  node: TreeNode,
  params: Array<TreeParam | TreeQueryParser>,
  generate: (options: {
    node: TreeNode
    importsMap: ImportsMap
    paramParsersMap: ParamParserRegistry
  }) => string,
  { paramParsers }: CompileParamParsersOptions = {}
): CompiledParamMatcher | undefined {
  if (!params.length) return
  warnUnknownParamParsers(node, params, paramParsers)
  const paramParsersMap = paramParsers ?? new Map()
  const importsMap = new ImportsMap()
  const code = generate({ node, importsMap, paramParsersMap })
  // only query parsers missing from the registry
  if (!code) return
  return {
    code,
    imports: getExperimentalImports(importsMap),
    paramParsers: getUsedParamParsers(params, paramParsersMap),
  }
}

function warnUnknownParamParsers(
  node: TreeNode,
  params: Array<TreeParam | TreeQueryParser>,
  paramParsers: ParamParserRegistry | undefined
) {
  for (const param of params) {
    const { parser } = param
    if (
      parser &&
      !NATIVE_PARAM_PARSERS.includes(parser) &&
      !(paramParsers && isRegisteredParser(param, paramParsers))
    ) {
      if (paramParsers) {
        diagnostics.VUE_ROUTER_B0019({ parser, fullPath: node.fullPath })
      } else {
        diagnostics.VUE_ROUTER_B0031({ parser, path: node.fullPath })
      }
    }
  }
}

function getExperimentalImports(importsMap: ImportsMap): string[] {
  return importsMap
    .getImportList('vue-router/experimental')
    .map(({ name }) => name)
}

function getUsedParamParsers(
  params: Array<TreeParam | TreeQueryParser>,
  paramParsers: ParamParserRegistry
): string[] {
  const used = new Set<string>()
  for (const param of params) {
    if (param.parser && isRegisteredParser(param, paramParsers)) {
      used.add(param.parser)
    }
  }
  return Array.from(used)
}

/**
 * Only `$parsers` takes query parsers.
 */
function isRegisteredParser(
  param: TreeParam | TreeQueryParser,
  paramParsers: ParamParserRegistry
): boolean {
  return param.type === 'query-parser'
    ? isQueryParser(param.parser, paramParsers)
    : !!(param.parser && getParamParserEntry(param.parser, paramParsers))
}

/**
 * Compiles a path in the string syntax of `createRouter()` (e.g.
 * `/users/:id(\\d+)?`) into the code of a path matcher for
 * `createFixedResolver()`. Prefer {@link compileFilePathMatcher}.
 *
 * @param path - full path of the route, starting with `/`
 * @param options - same as the options of the plugin
 */
export function compileStringPathMatcher(
  path: string,
  {
    paramParsers,
    parsersFrom,
    ...options
  }: CompileStringPathMatcherOptions = {}
): CompiledPathMatcher {
  const node = createRootTreeNode(resolveOptions(options)).insertParsedPath(
    path.replace(/^\//, '')
  )
  const params = node.pathParams.map(
    param =>
      parsersFrom?.pathParams.find(p => p.paramName === param.paramName) ??
      param
  )
  if (parsersFrom) warnUnknownParamParsers(parsersFrom, params, paramParsers)
  return compileNode(node, paramParsers, params)
}

function compileNode(
  node: TreeNode,
  paramParsers: ParamParserRegistry = new Map(),
  params = node.pathParams
): CompiledPathMatcher {
  const importsMap = new ImportsMap()
  const code = generatePathMatcher(node, importsMap, paramParsers, params)
  const imports = getExperimentalImports(importsMap)
  imports.unshift(
    node.isDynamicPath
      ? 'MatcherPatternPathDynamic'
      : 'MatcherPatternPathStatic'
  )

  return {
    code,
    imports,
    params: node.pathParams.map(({ paramName, optional, repeatable }) => ({
      name: paramName,
      optional,
      repeatable,
    })),
    score: node.score,
    paramParsers: getUsedParamParsers(params, paramParsers),
  }
}
