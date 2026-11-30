import { PrefixTree } from '../core/tree'
import { ImportsMap } from '../core/utils'
import { resolveOptions, type Options } from '../options'
import {
  generatePathMatcher,
  usesDynamicPathMatcher,
} from './generateRouteResolver'

/**
 * Options of {@link compilePathMatcher}.
 */
export interface CompilePathMatcherOptions extends Pick<
  Options,
  'caseSensitive' | 'trailingSlash'
> {}

/**
 * Path matcher compiled by {@link compilePathMatcher}.
 */
export interface CompiledPathMatcher {
  /**
   * Expression that creates the path matcher, e.g.
   * `new MatcherPatternPathStatic('/about', true)`.
   */
  code: string

  /**
   * Class used in {@link code}. Import it from `vue-router/experimental`.
   */
  matcher: 'MatcherPatternPathStatic' | 'MatcherPatternPathDynamic'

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
 * Compiles a path in the vue-router syntax (e.g. `/users/:id(\\d+)?`) into
 * the code of a path matcher for `createFixedResolver()`. Use it to generate
 * a resolver from routes that do not come from files.
 *
 * @param path - full path of the route, starting with `/`
 * @param options - same as the options of the plugin
 */
export function compilePathMatcher(
  path: string,
  options: CompilePathMatcherOptions = {}
): CompiledPathMatcher {
  const node = new PrefixTree(resolveOptions(options)).insertParsedPath(
    path.replace(/^\//, '')
  )

  return {
    code: generatePathMatcher(node, new ImportsMap(), new Map()),
    matcher: usesDynamicPathMatcher(node)
      ? 'MatcherPatternPathDynamic'
      : 'MatcherPatternPathStatic',
    params: node.pathParams.map(({ paramName, optional, repeatable }) => ({
      name: paramName,
      optional,
      repeatable,
    })),
    score: node.score,
  }
}
