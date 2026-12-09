import {
  createRouteTree,
  createRootTreeNode,
  type TreeNode,
} from '../core/tree'
import { ImportsMap } from '../core/utils'
import { resolveOptions, type Options } from '../options'
import { diagnostics } from '../diagnostics'
import { NATIVE_PARAM_PARSERS } from './generateParamParsers'
import { generatePathMatcher } from './generateRouteResolver'

/**
 * Options of {@link compileStringPathMatcher}.
 */
export interface CompileStringPathMatcherOptions extends Pick<
  Options,
  'caseSensitive' | 'trailingSlash'
> {}

/**
 * Options of {@link compileFilePathMatcher}.
 */
export interface CompileFilePathMatcherOptions
  extends CompileStringPathMatcherOptions, Pick<Options, 'pathParser'> {}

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
}

/**
 * Compiles a path in the file syntax (e.g. `users/[id=int]/[[tab]]`) into the
 * code of a path matcher for `createFixedResolver()`. This is the syntax of
 * the files in the pages folder, without the extension. Prefer it to
 * {@link compileStringPathMatcher}: it supports param parsers. Use it to
 * generate a resolver from routes that do not come from files.
 *
 * @param path - path of the route, relative to the pages folder
 * @param options - same as the options of the plugin
 */
export function compileFilePathMatcher(
  path: string,
  options: CompileFilePathMatcherOptions = {}
): CompiledPathMatcher {
  const node = createRouteTree(options).insert(path.replace(/^\//, ''), path)
  return compileTreeNodeMatcher(node)
}

/**
 * Compiles the path of a node of a route tree, e.g. from
 * {@link createRouteTree}, into the code of a path matcher for
 * `createFixedResolver()`. It uses the `caseSensitive` and `trailingSlash`
 * options of the tree.
 *
 * @param node - node of the route
 */
export function compileTreeNodeMatcher(node: TreeNode): CompiledPathMatcher {
  for (const param of node.pathParams) {
    if (param.parser && !NATIVE_PARAM_PARSERS.includes(param.parser)) {
      diagnostics.VUE_ROUTER_B0031({
        parser: param.parser,
        path: node.fullPath,
      })
    }
  }
  return compileNode(node)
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
  options: CompileStringPathMatcherOptions = {}
): CompiledPathMatcher {
  return compileNode(
    createRootTreeNode(resolveOptions(options)).insertParsedPath(
      path.replace(/^\//, '')
    )
  )
}

function compileNode(node: TreeNode): CompiledPathMatcher {
  const importsMap = new ImportsMap()
  // custom parsers are not supported: no parsers map
  const code = generatePathMatcher(node, importsMap, new Map())
  const imports = importsMap
    .getImportList('vue-router/experimental')
    .map(({ name }) => name)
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
  }
}
