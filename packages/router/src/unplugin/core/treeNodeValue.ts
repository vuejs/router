import {
  QUERY_PARSERS_KEY,
  type CustomRouteBlock,
  type CustomRouteBlockPathParamOptions,
} from './customBlock'
import { joinPath, mergeRouteRecordOverride } from './utils'
import { diagnostics } from '../diagnostics'
import { encodePath } from '../../encoding'
import { isAbsolutePath } from '../utils'
import { Score } from '../../experimental/route-resolver/matchers/path-score'

export const enum TreeNodeType {
  static,
  group,
  param,
}

const RE_HEX_CHARS = /^[0-9a-fA-F]{2}$/

/**
 * Internal merged-overrides shape used by tree nodes. Same structure as
 * {@link CustomRouteBlock} (the user-facing `<route>` block / `definePage()`
 * payload).
 */
export type RouteRecordOverride = CustomRouteBlock

export type PathSubSegment = string | TreePathParam

// internal name used for overrides set by file-based conventions (e.g. _parent)
export const CONVENTION_OVERRIDE_NAME = '@@convention'
// internal name used for overrides done by the user at build time
export const EDITS_OVERRIDE_NAME = '@@edits'
// internal prefix used for the static `meta` of each file's `definePage()`
const DEFINE_PAGE_META_OVERRIDE_NAME = '@@definePage:'

/**
 * Order in which overrides are merged: conventions first, then file overrides,
 * then `definePage()` meta, and build-time edits last.
 */
function overrideRank(name: string) {
  if (name === CONVENTION_OVERRIDE_NAME) return 0
  if (name.startsWith(DEFINE_PAGE_META_OVERRIDE_NAME)) return 2
  if (name === EDITS_OVERRIDE_NAME) return 3
  return 1
}

interface ResolvedParams {
  pathSubSegments: PathSubSegment[][]
  pathParams: TreePathParam[]
  queryParams: TreeQueryParam[]
  queryMatchers: TreeQueryMatcher[]
  hashParams: TreeHashParam[]
  unknownPathParamNames: string[]
}

class _TreeNodeValueBase {
  /**
   * flag based on the type of the segment
   */
  _type: TreeNodeType

  parent: TreeNodeValue | undefined

  /**
   * segment as defined by the file structure e.g. keeps the `index` name, `(group-name)`
   */
  rawSegment: string
  /**
   * transformed version of the segment into a vue-router path. e.g. `'index'` becomes `''` and `[param]` becomes
   * `:param`, `prefix-[param]-end` becomes `prefix-:param-end`.
   */
  pathSegment: string

  /**
   * Array of sub segments. This is usually one single elements but can have more for paths like `prefix-[param]-end.vue`
   */
  subSegments: PathSubSegment[]

  /**
   * Overrides defined by each file. The map is necessary to handle named views.
   */
  private _overrides = new Map<string, RouteRecordOverride>()
  /**
   * Merged result of `_overrides`. Reset by every method that writes to them.
   */
  private _mergedOverrides: RouteRecordOverride | null = null
  /**
   * Params and path sub segments resolved from the overrides. Reset with
   * `_mergedOverrides`.
   */
  private _resolved: ResolvedParams | null = null
  /**
   * Edits of path params done through the resolved params, by the name in the
   * file or the `path` override. They are kept like other edits.
   */
  private _paramEdits = new Map<string, PathParamEdits>()

  /**
   * View name (Vue Router feature) mapped to their corresponding file. By default, the view name is `default` unless
   * specified with a `@` e.g. `index@aux.vue` will have a view name of `aux`.
   */
  components = new Map<string, string>()

  constructor(
    rawSegment: string,
    parent: TreeNodeValue | undefined,
    pathSegment: string = rawSegment,
    subSegments: PathSubSegment[] = [pathSegment]
  ) {
    // type should be defined in child
    this._type = 0
    this.rawSegment = rawSegment
    this.pathSegment = pathSegment
    this.subSegments = subSegments
    this.parent = parent
  }

  /**
   * Path of the node. Can be absolute or not. If it has been overridden, it
   * will return the overridden path.
   */
  get path(): string {
    return this.overrides.path ?? this.pathSegment
  }

  /**
   * Aliases of the node if any.
   */
  get alias(): string[] {
    return this.overrides.alias ?? []
  }

  /**
   * Full path of the node including parent nodes.
   */
  get fullPath(): string {
    const pathSegment = this.path
    // if the path is absolute, we don't need to join it with the parent
    if (isAbsolutePath(pathSegment)) {
      return pathSegment
    }

    return joinPath(this.parent?.fullPath ?? '', pathSegment)
  }

  /**
   * Gets all the query params for the node. This does not include params from parent nodes.
   */
  get queryParams(): TreeQueryParam[] {
    return this._resolveParams().queryParams
  }

  /**
   * Query params and query parsers declared on this node, in declaration
   * order. This does not include the ones of parent nodes.
   */
  get queryMatchers(): TreeQueryMatcher[] {
    return this._resolveParams().queryMatchers
  }

  /**
   * Query parsers listed in `params.query.$parsers` of this node, in order.
   * This does not include the ones of parent nodes.
   */
  get queryParsers(): TreeQueryParser[] {
    return this.queryMatchers.filter(isTreeQueryParser)
  }

  /**
   * Gets hash params declared on this node.
   */
  get hashParams(): TreeHashParam[] {
    return this._resolveParams().hashParams
  }

  /**
   * Gets path, query, and hash params declared on this node.
   */
  get params(): TreeParam[] {
    return [...this.pathParams, ...this.queryParams, ...this.hashParams]
  }

  /**
   * Sub segments of each `/` separated segment of the node path. They come
   * from the `path` override when there is one, otherwise from the file. Their
   * params are the ones returned by `pathParams`.
   */
  get pathSubSegments(): PathSubSegment[][] {
    return this._resolveParams().pathSubSegments
  }

  /**
   * Gets the path params for the node. They come from the `path` override when
   * there is one, otherwise from the file based segment. Parsers declared in
   * `params.path` are applied on top. This does not include params from parent
   * nodes.
   */
  get pathParams(): TreePathParam[] {
    return this._resolveParams().pathParams
  }

  /**
   * Names declared in `params.path` that are not params of the node path.
   * Read it after all the edits, e.g. once `extendRoute()` is done.
   *
   * @internal
   */
  get unknownPathParamNames(): string[] {
    return this._resolveParams().unknownPathParamNames
  }

  private _resolveParams(): ResolvedParams {
    if (this._resolved) return this._resolved

    const { path: overridePath, params } = this.overrides
    const declaredPathParams = params?.path
    const pathParams: TreePathParam[] = []
    // names in the file or the `path` override, not the edited ones
    const paramNames = new Set<string>()
    const pathSubSegments = (
      overridePath == null
        ? this.pathSegment
          ? splitSubSegments(this.subSegments)
          : []
        : overridePath
            .split('/')
            .filter(Boolean)
            .map(segment => parseRawPathSegment(segment)[2])
    ).map(subSegments =>
      subSegments.map(subSegment => {
        if (typeof subSegment === 'string') return subSegment
        if (subSegment.repeatable && subSegments.length > 1) {
          diagnostics.VUE_ROUTER_B0029({
            paramName: subSegment.paramName,
            segment: this.rawSegment,
          })
        }
        paramNames.add(subSegment.paramName)
        const declared = declaredPathParams?.[subSegment.paramName]
        // copies keep the file segments unchanged by edits
        const resolved = ParsedPathParam.resolve(
          subSegment,
          this.rawSegment,
          declared === undefined
            ? {}
            : this._getDeclaredChanges(subSegment, declared),
          this._paramEdits
        )
        pathParams.push(resolved)
        return resolved
      })
    )

    const queryMatchers = this._resolveQueryMatchers(params?.query)

    return (this._resolved = {
      pathSubSegments,
      pathParams,
      // only for B0041. Not emitted here: `extendRoute()` can read the params,
      // then add these names to the path. Emitted at codegen instead
      unknownPathParamNames: Object.keys(declaredPathParams ?? {}).filter(
        paramName => !paramNames.has(paramName)
      ),
      queryParams: queryMatchers.filter(isTreeQueryParam),
      queryMatchers,
      hashParams: this._resolveHashParams(params?.hash),
    })
  }

  /**
   * Returns the parser and regexp declared in `params.path` for `param`.
   */
  private _getDeclaredChanges(
    param: TreePathParam,
    declared: string | null | CustomRouteBlockPathParamOptions
  ): PathParamEdits {
    const { parser, re }: CustomRouteBlockPathParamOptions =
      declared && typeof declared === 'object' ? declared : { parser: declared }
    const changes: PathParamEdits = {}

    if (re != null) {
      if (param.re) {
        diagnostics.VUE_ROUTER_B0025({
          paramName: param.paramName,
          segment: this.rawSegment,
          pathRe: param.re,
          declaredRe: re,
        })
      }
      changes.re = validateParamRe(param, re, this.rawSegment)
    }

    // an explicit `null` removes the parser declared in the file name
    if (parser !== undefined) {
      if (parser && param.parser) {
        diagnostics.VUE_ROUTER_B0021({
          paramName: param.paramName,
          segment: this.rawSegment,
          filenameParser: param.parser,
          declaredParser: parser,
        })
      }
      changes.parser = parser
    }

    return changes
  }

  private _resolveQueryMatchers(
    paramsQuery: NonNullable<CustomRouteBlock['params']>['query'] = {}
  ): TreeQueryMatcher[] {
    const queryParams: TreeQueryMatcher[] = []

    for (var paramName in paramsQuery) {
      var config = paramsQuery[paramName]
      // shouldn't happen
      if (!config) continue
      if (Array.isArray(config)) {
        // the types cannot reject a list on another key
        if (paramName !== QUERY_PARSERS_KEY) {
          diagnostics.VUE_ROUTER_B0042({
            paramName,
            segment: this.rawSegment,
          })
          continue
        }
        for (const parser of config) {
          queryParams.push({ type: 'query-parser', parser })
        }
      } else if (typeof config === 'string') {
        queryParams.push({
          type: 'query',
          paramName,
          parser: config,
          format: null,
        })
      } else {
        queryParams.push({
          type: 'query',
          paramName,
          parser: config.parser || null,
          format: config.format || null,
          defaultValue: config.default,
          required: config.required,
        })
      }
    }

    return queryParams
  }

  private _resolveHashParams(
    hash: NonNullable<CustomRouteBlock['params']>['hash'] = {}
  ): TreeHashParam[] {
    const paramNames = Object.keys(hash)
    // the last one wins, like other overrides
    const paramName = paramNames.at(-1)
    if (paramNames.length > 1) {
      diagnostics.VUE_ROUTER_B0022({
        segment: this.rawSegment,
        usedParamName: paramName!,
        ignoredParamNames: paramNames.slice(0, -1).join(', '),
      })
    }

    let config = paramName ? hash[paramName] : undefined
    if (typeof config === 'string') config = { parser: config }

    return paramName && config
      ? [
          {
            type: 'hash',
            paramName,
            parser: config.parser || null,
            defaultValue: config.default,
            required: config.required,
          },
        ]
      : []
  }

  toString(): string {
    let value = ''
    // index.vue (home).vue
    if (!this.pathSegment) {
      value += '<index>' + (this.isIndex ? '' : ' ' + this.rawSegment)
    } else {
      value += this.pathSegment
    }

    if (this.alias.length) {
      value += ` alias(${this.alias.join(', ')})`
    }

    return value
  }

  isParam(): this is TreeNodeValueParam {
    return !!(this._type & TreeNodeType.param)
  }

  isStatic(): this is TreeNodeValueStatic {
    return this._type === TreeNodeType.static
  }

  isGroup(): this is TreeNodeValueGroup {
    return this._type === TreeNodeType.group
  }

  /**
   * Whether this node is the index route of its parent, e.g. `index.vue` or
   * an inserted empty path. A parsed `index` path is not.
   */
  get isIndex(): boolean {
    return this.isStatic() && !this.pathSegment
  }

  get overrides(): RouteRecordOverride {
    return (this._mergedOverrides ??= [...this._overrides.entries()]
      .sort(([nameA], [nameB]) => {
        const rank = overrideRank(nameA) - overrideRank(nameB)
        return rank || (nameA === nameB ? 0 : nameA < nameB ? -1 : 1)
      })
      .reduce((acc, [name, routeBlock]) => {
        return mergeRouteRecordOverride(
          acc,
          routeBlock,
          // `definePage()` meta replaces across named views, unlike route blocks
          !name.startsWith(DEFINE_PAGE_META_OVERRIDE_NAME)
        )
      }, {} as RouteRecordOverride))
  }

  private _resetOverrides() {
    this._mergedOverrides = null
    this._resolved = null
  }

  /**
   * Static `props` of each view: the `props` edit if any, else the `props`
   * of the file of the view. Only `true` and `false` are static.
   *
   * @internal
   */
  get viewProps(): Record<string, boolean> {
    const edit = this._overrides.get(EDITS_OVERRIDE_NAME)?.props
    // view names come from file names, e.g. `@constructor`
    const props: Record<string, boolean> = Object.create(null)
    for (const [view, filePath] of this.components) {
      const value = edit ?? this._overrides.get(filePath)?.props
      if (typeof value === 'boolean') props[view] = value
    }
    return props
  }

  /**
   * Whether `meta` was replaced at build time, e.g. with `route.meta = {}` in
   * `extendRoute()`. The runtime `definePage()` meta must then be dropped.
   *
   * @internal
   */
  _metaReplaced = false

  /**
   * `props` and `meta` set at build time, e.g. in `extendRoute()`. They are
   * merged after the runtime `definePage()` data so they always win.
   *
   * @internal
   */
  get edits(): Pick<RouteRecordOverride, 'meta' | 'props'> | undefined {
    const { meta, props } = this._overrides.get(EDITS_OVERRIDE_NAME) ?? {}
    return meta || props != null ? { meta, props } : undefined
  }

  setOverride(filePath: string, routeBlock: CustomRouteBlock | undefined) {
    this._overrides.set(filePath, routeBlock || {})
    this._resetOverrides()
  }

  /**
   * Set the static `meta` extracted from the `definePage()` of a file.
   * It replaces the meta of other files instead of deeply merging like route
   * blocks, matching the runtime merge of named views.
   */
  setDefinePageMeta(filePath: string, meta: CustomRouteBlock['meta']) {
    if (meta) {
      this._overrides.set(DEFINE_PAGE_META_OVERRIDE_NAME + filePath, { meta })
      this._resetOverrides()
    } else {
      this.removeDefinePageMeta(filePath)
    }
  }

  /**
   * Remove the static `meta` contributed by the `definePage()` of a file, e.g.
   * when the file is deleted. Meta from the other files is kept.
   */
  removeDefinePageMeta(filePath: string) {
    if (this._overrides.delete(DEFINE_PAGE_META_OVERRIDE_NAME + filePath)) {
      this._resetOverrides()
    }
  }

  /**
   * Remove all overrides for a given key.
   *
   * @param key - key to remove from the override, e.g. path, name, etc
   */
  removeOverride(key: keyof CustomRouteBlock) {
    for (const [_filePath, routeBlock] of this._overrides) {
      delete routeBlock[key]
    }
    this._resetOverrides()
  }

  /**
   * Add an override to the current node by merging with the existing values.
   *
   * @param filePath - The file path to add to the override
   * @param routeBlock - The route block to add to the override
   */
  mergeOverride(filePath: string, routeBlock: CustomRouteBlock) {
    const existing = this._overrides.get(filePath) || {}
    this._overrides.set(
      filePath,
      // edits, e.g. `addToMeta()`, deeply merge with the existing values
      mergeRouteRecordOverride(existing, routeBlock, true)
    )
    this._resetOverrides()
  }

  /**
   * Add an override to the current node using the special file path `@@edits` that makes this added at build time.
   *
   * @param routeBlock -  The route block to add to the override
   */
  addEditOverride(routeBlock: CustomRouteBlock) {
    return this.mergeOverride(EDITS_OVERRIDE_NAME, routeBlock)
  }

  /**
   * Set a specific value in the _edits_ override.
   *
   * @param key - key to set in the override, e.g. path, name, etc
   * @param value - value to set in the override
   */
  setEditOverride<K extends keyof RouteRecordOverride>(
    key: K,
    value: RouteRecordOverride[K]
  ) {
    // return this.mergeOverride(EDITS_OVERRIDE_NAME, routeBlock)
    if (!this._overrides.has(EDITS_OVERRIDE_NAME)) {
      this._overrides.set(EDITS_OVERRIDE_NAME, {})
    }

    const existing = this._overrides.get(EDITS_OVERRIDE_NAME)!
    existing[key] = value
    this._resetOverrides()
  }
}

/**
 * - Static
 * - Static + Custom Param (subSegments)
 * - Static + Param (subSegments)
 * - Custom Param
 * - Param
 * - CatchAll
 */

/**
 * Static path like `/users`, `/users/list`, etc
 * @extends _TreeNodeValueBase
 */
export class TreeNodeValueStatic extends _TreeNodeValueBase {
  override _type: TreeNodeType.static = TreeNodeType.static

  constructor(
    rawSegment: string,
    parent: TreeNodeValue | undefined,
    pathSegment = rawSegment,
    subSegments?: PathSubSegment[]
  ) {
    super(rawSegment, parent, pathSegment, subSegments)
  }
}

export class TreeNodeValueGroup extends _TreeNodeValueBase {
  override _type: TreeNodeType.group = TreeNodeType.group
  groupName: string

  constructor(
    rawSegment: string,
    parent: TreeNodeValue | undefined,
    pathSegment: string,
    groupName: string
  ) {
    super(rawSegment, parent, pathSegment)
    this.groupName = groupName
  }
}

export type TreeParam = TreePathParam | TreeQueryParam | TreeHashParam

export interface TreePathParam {
  type: 'path'
  paramName: string
  modifier: string
  optional: boolean
  repeatable: boolean
  isSplat: boolean
  parser: string | null
  /**
   * Source of the custom regexp used to match the param. `null` uses the
   * default one.
   */
  re: string | null
}

export interface TreeHashParam {
  type: 'hash'
  paramName: string
  parser: string | null
  defaultValue?: string
  required?: boolean
}

export function isTreeHashParam(
  param: TreeParam | PathSubSegment
): param is TreeHashParam {
  return typeof param !== 'string' && param.type === 'hash'
}

/**
 * Query parser listed in `params.query.$parsers`. It reads the whole query and
 * adds several params.
 */
export interface TreeQueryParser {
  type: 'query-parser'
  parser: string
}

/**
 * Entry of the `query` matchers of a node.
 */
export type TreeQueryMatcher = TreeQueryParam | TreeQueryParser

export function isTreeQueryParam(
  matcher: TreeQueryMatcher
): matcher is TreeQueryParam {
  return matcher.type === 'query'
}

export function isTreeQueryParser(
  matcher: TreeQueryMatcher
): matcher is TreeQueryParser {
  return matcher.type === 'query-parser'
}

export interface TreeQueryParam {
  type: 'query'
  paramName: string

  queryKey?: string

  parser: string | null

  format: 'value' | 'array' | null

  /**
   * Expression to be passed as is to the default value of the param.
   */
  defaultValue?: string

  /**
   * Whether the query param is required.
   *
   * @default false
   */
  required?: boolean
}

/**
 * Checks if a path, query, or hash param is optional.
 *
 * @internal
 */
export function isTreeParamOptional(param: TreeParam): boolean {
  if (param.type === 'path') {
    return param.optional
  }
  return hasTreeParamDefault(param) || !param.required
}

export function hasTreeParamDefault(
  param: TreeQueryParam | TreeHashParam
): boolean {
  return param.defaultValue !== undefined && param.defaultValue !== 'undefined'
}

/**
 * Checks if a TreePathParam or TreeQueryParam is repeatable (array).
 *
 * @internal
 */
export function isTreeParamRepeatable(param: TreeParam): boolean {
  if (isTreeHashParam(param)) return false
  if (param.type === 'path') {
    return param.repeatable
  }
  return param.format === 'array'
}

/**
 * Checks if a param is a TreePathParam.
 *
 * @internal
 */
export function isTreePathParam(
  param: TreeParam | PathSubSegment
): param is TreePathParam {
  return typeof param !== 'string' && param.type === 'path'
}

/**
 * To escape regex characters in the path segment.
 * @internal
 */
const REGEX_CHARS_RE = /[.+*?^${}()[\]/\\|]/g

/**
 * Escapes regex characters in a string to be used in a regex pattern.
 * @param str - The string to escape.
 *
 * @internal
 */
export const escapeRegex = (str: string): string =>
  str.replace(REGEX_CHARS_RE, '\\$&')

export class TreeNodeValueParam extends _TreeNodeValueBase {
  override _type: TreeNodeType.param = TreeNodeType.param

  /**
   * @param rawSegment The raw segment as defined by the file structure, e.g.
   * `[id]`, `prefix-[param]-end`, etc.
   *
   * @param parent The parent node in the tree, if any.
   *
   * @param pathSegment The transformed version of the segment into a
   * vue-router path, e.g. `:id`, `prefix-:param-end`, etc.
   *
   * @param subSegments Array of sub segments. This is usually one single
   * element but can have more for paths like `prefix-[param]-end.vue`.
   */
  constructor(
    rawSegment: string,
    parent: TreeNodeValue | undefined,
    pathSegment: string,
    subSegments: PathSubSegment[]
  ) {
    super(rawSegment, parent, pathSegment, subSegments)
  }

  override toString(): string {
    const params =
      this.params.length > 0
        ? ` 𝑥(` +
          this.params
            .map(
              p =>
                (p.type === 'query' ? '?' : '') +
                `${p.paramName}${p.type === 'path' ? p.modifier : ''}` +
                (p.parser ? '=' + p.parser : '')
            )
            .join(', ') +
          ')'
        : ''
    return `${this.pathSegment}` + params
  }
}

export type TreeNodeValue =
  | TreeNodeValueStatic
  | TreeNodeValueParam
  | TreeNodeValueGroup

export interface TreeNodeValueOptions extends ParseSegmentOptions {
  /**
   * Format of the route path. Defaults to `file` which is the format used by vue-router and matches the file
   * structure (e.g. `index`, ``, or `users/[id]`). In `path` format, routes are expected in the format of vue-router
   * (e.g. `/` or '/users/:id' ).
   *
   * @default `'file'`
   */
  format?: 'file' | 'path'
}

/**
 * Resolves the options for the TreeNodeValue.
 *
 * @param options - options to resolve
 * @returns resolved options
 */
function resolveTreeNodeValueOptions(
  options: TreeNodeValueOptions
): Required<TreeNodeValueOptions> {
  return {
    format: 'file',
    dotNesting: true,
    ...options,
  }
}

/**
 * Creates a new TreeNodeValue based on the segment. The result can be a static segment, group segment or a param segment.
 *
 * @param segment - path segment
 * @param parent - parent node
 * @param options - options
 */
export function createTreeNodeValue(
  segment: string,
  parent?: TreeNodeValue,
  opts: TreeNodeValueOptions = {}
): TreeNodeValue {
  // ensure default options
  const options = resolveTreeNodeValueOptions(opts)

  if (!segment || (segment === 'index' && options.format === 'file')) {
    return new TreeNodeValueStatic(segment, parent, '')
  }

  // extract the group between parentheses
  const openingPar = segment.indexOf('(')

  // only apply to files, not to manually added routes
  if (options.format === 'file' && openingPar >= 0) {
    let groupName: string

    const closingPar = segment.lastIndexOf(')')
    if (closingPar < 0 || closingPar < openingPar) {
      diagnostics.VUE_ROUTER_B0010({ segment })

      // avoid parsing errors
      return new TreeNodeValueStatic(segment, parent, segment)
    }

    groupName = segment.slice(openingPar + 1, closingPar)
    const before = segment.slice(0, openingPar)
    const after = segment.slice(closingPar + 1)

    if (!before && !after) {
      // pure group: no contribution to the path
      return new TreeNodeValueGroup(segment, parent, '', groupName)
    }
  }

  const [pathSegment, pathParams, subSegments] =
    options.format === 'path'
      ? parseRawPathSegment(segment)
      : // by default, we use the file format
        parseFileSegment(segment, options)

  if (pathParams.length) {
    // the params are read back from `subSegments` by `pathParams`
    return new TreeNodeValueParam(segment, parent, pathSegment, subSegments)
  }

  return new TreeNodeValueStatic(segment, parent, pathSegment, subSegments)
}

/**
 * Splits sub segments at the `/` kept in static strings by dot nesting
 * (`a.[id].b`) and parsed paths (`:id/b`), one array per path segment.
 */
function splitSubSegments(subSegments: PathSubSegment[]): PathSubSegment[][] {
  const segments: PathSubSegment[][] = [[]]
  for (const subSegment of subSegments) {
    if (typeof subSegment === 'string') {
      const [first, ...rest] = subSegment.split('/')
      if (first) segments.at(-1)!.push(first)
      for (const piece of rest) segments.push(piece ? [piece] : [])
    } else {
      segments.at(-1)!.push(subSegment)
    }
  }
  return segments.filter(segment => segment.length > 0)
}

/**
 * Computes the score of a path segment. Handles mixed static/param parts.
 */
export function subSegmentsToScore(subSegments: PathSubSegment[]): number[] {
  return subSegments.map(segment => {
    if (typeof segment === 'string') {
      return Score.Static
    } else {
      const malus = segment.isSplat
        ? Score.Splat
        : (segment.optional ? Score.Optional : 0) +
          (segment.repeatable ? Score.Repeatable : 0)

      return Score.Param + (segment.re ? Score.CustomRegExp : 0) - malus
    }
  })
}

/**
 * Generates the regex pattern for a path segment.
 *
 * @param subSegments - sub segments of the path segment
 */
export function subSegmentsToRe(subSegments: PathSubSegment[]): string {
  let regexp = ''
  for (const segment of subSegments) {
    // skip empty sub segments
    if (!segment) continue

    if (typeof segment === 'string') {
      regexp += escapeRegex(segment)
    } else {
      var customRe = segment.re
      var re = segment.isSplat
        ? '(.*)'
        : customRe
          ? segment.repeatable
            ? // each repetition must match the custom regexp
              `((?:${customRe})(?:\\/(?:${customRe}))*)`
            : `(${customRe})`
          : segment.repeatable
            ? '(.+?)'
            : '([^/]+?)'
      // the path regexp moves the slash of a lone optional param into the group
      if (segment.optional) re += '?'
      regexp += re
    }
  }
  return regexp
}

const enum ParseFileSegmentState {
  static,
  paramOptional, // within [[]] or []
  param, // within []
  paramParser, // [param=type]
  modifier, // after the ]
  charCode, // [x+HH] hex character code
}

/**
 * Options passed to `parseSegment()`to control how a segment of a file path is
 * parsed. e.g. in `/users/[id]`, `users` and `[id]` are segments.
 */
export interface ParseSegmentOptions {
  /**
   * Should we allow dot nesting in the param name. e.g. `users.[id]` will be
   * parsed as `users/[id]` if this is `true`, nesting. Note this only works
   * for the `file` format.
   *
   * @default `true`
   */
  dotNesting?: boolean
}

const IS_VARIABLE_CHAR_RE = /[0-9a-zA-Z_]/
const COLON_RE = /:/g
// same rule as the core path tokenizer
const INVALID_PARAM_NAME_CHARS_RE = /[^0-9a-zA-Z_]/g

/**
 * Parses a segment into the route path segment and the extracted params.
 *
 * @param segment - segment to parse without the extension
 * @returns - the pathSegment and the params
 */
function parseFileSegment(
  segment: string,
  { dotNesting }: ParseSegmentOptions
): [string, TreePathParam[], PathSubSegment[]] {
  let buffer = ''
  let paramParserBuffer = ''
  let state: ParseFileSegmentState = ParseFileSegmentState.static
  const params: TreePathParam[] = []
  let pathSegment = ''
  const subSegments: PathSubSegment[] = []
  let currentTreeRouteParam: TreePathParam = new ParsedPathParam(segment)

  // position in segment
  let pos = 0
  // current char
  let c: string

  function consumeBuffer() {
    if (state === ParseFileSegmentState.static) {
      // Encode static segments for URL safety, but preserve slashes from dotNesting
      const encodedBuffer = buffer
        .split('/')
        .map(part => encodePath(part))
        .join('/')
      // a `:` would start a param in the path string
      pathSegment += encodedBuffer.replace(COLON_RE, '\\:')
      subSegments.push(encodedBuffer)
    } else if (state === ParseFileSegmentState.modifier) {
      currentTreeRouteParam.paramName = buffer
      currentTreeRouteParam.parser = paramParserBuffer || null
      currentTreeRouteParam.modifier = currentTreeRouteParam.optional
        ? currentTreeRouteParam.repeatable
          ? '*'
          : '?'
        : currentTreeRouteParam.repeatable
          ? '+'
          : ''

      // reset the buffers
      buffer = ''
      paramParserBuffer = ''

      pathSegment += `:${currentTreeRouteParam.paramName}${
        currentTreeRouteParam.isSplat
          ? '(.*)'
          : // Only append () if necessary
            pos < segment.length - 1 &&
              IS_VARIABLE_CHAR_RE.test(segment[pos + 1]!)
            ? '()'
            : // allow routes like /[id]_suffix to make suffix static and not part of the param
              ''
      }${currentTreeRouteParam.modifier}`
      params.push(currentTreeRouteParam)
      subSegments.push(currentTreeRouteParam)
      currentTreeRouteParam = new ParsedPathParam(segment)
    } else if (state === ParseFileSegmentState.charCode) {
      if (buffer.length !== 2) {
        throw new SyntaxError(
          `Invalid character code in segment "${segment}". Hex code must be exactly 2 digits, got "${buffer}"`
        )
      }
      // `parseInt` stops at the first non-hex character, so a buffer like
      // `1g` would be leniently parsed as `0x1` instead of being rejected.
      // Require both characters to be hex digits before decoding.
      if (!RE_HEX_CHARS.test(buffer)) {
        throw new SyntaxError(
          `Invalid hex code "${buffer}" in segment "${segment}"`
        )
      }
      const char = String.fromCharCode(parseInt(buffer, 16))
      pathSegment += char
      subSegments.push(char)
    }
    buffer = ''
  }

  for (pos = 0; pos < segment.length; pos++) {
    c = segment[pos]!

    if (state === ParseFileSegmentState.static) {
      if (c === '[') {
        // avoid adding the leading empty string for segments that start with a param
        if (buffer) {
          consumeBuffer()
        }
        // check if it's an optional param or not
        state = ParseFileSegmentState.paramOptional
      } else {
        // append the char to the buffer or if the dotNesting option
        // is enabled (by default it is), transform into a slash
        buffer += dotNesting && c === '.' ? '/' : c
      }
    } else if (state === ParseFileSegmentState.paramOptional) {
      if (c === '[') {
        currentTreeRouteParam.optional = true
      } else if (c === '.') {
        currentTreeRouteParam.isSplat = true
        pos += 2 // skip the other 2 dots
      } else {
        // keep it for the param
        buffer += c
      }
      state = ParseFileSegmentState.param
    } else if (state === ParseFileSegmentState.param) {
      if (c === ']') {
        if (currentTreeRouteParam.optional) {
          // skip the next ]
          pos++
        }
        state = ParseFileSegmentState.modifier
      } else if (c === '.' && !buffer && segment.startsWith('..', pos + 1)) {
        // `[[...path]]`, a dot inside the name is not a splat
        currentTreeRouteParam.isSplat = true
        pos += 2 // skip the other 2 dots
      } else if (c === '=') {
        // TODO: better error if param name is empty
        state = ParseFileSegmentState.paramParser
        paramParserBuffer = ''
      } else if (
        c === '+' &&
        buffer === 'x' &&
        !currentTreeRouteParam.isSplat &&
        !currentTreeRouteParam.optional
      ) {
        // Found [x+ pattern - switch to hex character code parsing
        // This is NOT a parameter, it's a special character encoding
        buffer = ''
        state = ParseFileSegmentState.charCode
      } else {
        buffer += c
      }
    } else if (state === ParseFileSegmentState.modifier) {
      if (c === '+') {
        currentTreeRouteParam.repeatable = true
      } else {
        // parse this character again
        pos--
      }
      consumeBuffer()
      // start again
      state = ParseFileSegmentState.static
    } else if (state === ParseFileSegmentState.paramParser) {
      if (c === ']') {
        if (currentTreeRouteParam.optional) {
          // skip the next ]
          pos++
        }
        state = ParseFileSegmentState.modifier
      } else {
        paramParserBuffer += c
      }
    } else if (state === ParseFileSegmentState.charCode) {
      // Parsing hex character code: [x+HH] where HH is 2 hex digits
      if (c === ']') {
        consumeBuffer()
        state = ParseFileSegmentState.static
      } else {
        buffer += c
      }
    }
  }

  if (
    state === ParseFileSegmentState.param ||
    state === ParseFileSegmentState.paramOptional ||
    state === ParseFileSegmentState.paramParser ||
    state === ParseFileSegmentState.charCode
  ) {
    throw new SyntaxError(`Invalid segment: "${segment}"`)
  }

  if (buffer) {
    consumeBuffer()
  }

  return [pathSegment, params, subSegments]
}

// TODO: this logic is flawed because it only handles segments. We should use the path parser from vue router that already has all this logic baked in.

const enum ParseRawPathSegmentState {
  static,
  param, // after :
  regexp, // after :id(
  modifier, // after :id(...)
}

const IS_MODIFIER_RE = /[+*?]/
// `%` encoded by `encodePath()` in front of a valid escape, e.g. `%25C3`
const ENC_PERCENT_SEQUENCE_RE = /%25([0-9A-Fa-f]{2})/g

/**
 * Parses a raw path segment like the `:id` in a route `/users/:id`.
 *
 * @param segment - segment to parse without the extension
 * @returns - the pathSegment and the params
 */
function parseRawPathSegment(
  segment: string
): [string, TreePathParam[], PathSubSegment[]] {
  let buffer = ''
  let state: ParseRawPathSegmentState = ParseRawPathSegmentState.static
  const params: TreePathParam[] = []
  const subSegments: PathSubSegment[] = []
  let currentTreeRouteParam = new ParsedPathParam(segment)
  let paramName = ''

  // position in segment
  let pos = 0
  // current char
  let c: string

  function consumeBuffer() {
    if (state === ParseRawPathSegmentState.static) {
      // skip empty parts around params, like the file parser. Matchers compare
      // encoded urls, the path keeps the characters as written. Existing
      // percent encoded sequences are kept, like `new URL()` does
      if (buffer)
        subSegments.push(
          encodePath(buffer).replace(ENC_PERCENT_SEQUENCE_RE, '%$1')
        )
    } else if (
      state === ParseRawPathSegmentState.param ||
      state === ParseRawPathSegmentState.regexp ||
      state === ParseRawPathSegmentState.modifier
    ) {
      // Check if the parameter name is empty and assign a default name
      if (!paramName) {
        diagnostics.VUE_ROUTER_B0011({ segment })
        paramName = 'pathMatch'
      }
      currentTreeRouteParam.paramName = paramName
      paramName = ''
      // we consume the current param
      subSegments.push(currentTreeRouteParam)
      params.push(currentTreeRouteParam)
      currentTreeRouteParam = new ParsedPathParam(segment)
    }
    // no other cases

    buffer = ''
  }

  for (pos = 0; pos < segment.length; pos++) {
    c = segment[pos]!

    if (c === '\\') {
      // skip the next char
      pos++
      // regexps keep the escape, e.g. `\d+`, except for the route syntax `\)`
      buffer +=
        (state === ParseRawPathSegmentState.regexp && segment[pos] !== ')'
          ? c
          : '') + segment[pos]
      continue
    }

    if (state === ParseRawPathSegmentState.static) {
      if (c === ':') {
        consumeBuffer()
        // check if it's an optional param or not
        state = ParseRawPathSegmentState.param
      } else {
        buffer += c
      }
    } else if (state === ParseRawPathSegmentState.param) {
      if (c === '(') {
        // consume the param name and start the regexp
        paramName = buffer
        buffer = ''
        state = ParseRawPathSegmentState.regexp
      } else if (IS_MODIFIER_RE.test(c)) {
        // add as modifier
        currentTreeRouteParam.modifier = c
        currentTreeRouteParam.optional = c === '?' || c === '*'
        currentTreeRouteParam.repeatable = c === '+' || c === '*'
        // consume the param
        consumeBuffer()
        // start again
        state = ParseRawPathSegmentState.static
      } else if (IS_VARIABLE_CHAR_RE.test(c)) {
        buffer += c
        // keep it as we could be at the end of the string
        paramName = buffer
      } else {
        paramName = buffer
        // we reached the end of the param
        consumeBuffer()
        // we need to parse this again
        pos--
        state = ParseRawPathSegmentState.static
      }
    } else if (state === ParseRawPathSegmentState.regexp) {
      if (c === ')') {
        if (buffer === '.*') {
          currentTreeRouteParam.isSplat = true
        } else if (buffer) {
          ParsedPathParam.setParsedRe(currentTreeRouteParam, buffer)
        }
        // we don't reset the buffer but it needs to be consumed
        // check if there is a modifier
        state = ParseRawPathSegmentState.modifier
      } else {
        buffer += c
      }
    } else if (state === ParseRawPathSegmentState.modifier) {
      if (IS_MODIFIER_RE.test(c)) {
        currentTreeRouteParam.modifier = c
        currentTreeRouteParam.optional = c === '?' || c === '*'
        currentTreeRouteParam.repeatable = c === '+' || c === '*'
      } else {
        // parse this character again
        pos--
      }
      // add the param to the segment list
      consumeBuffer()
      // start again
      state = ParseRawPathSegmentState.static
    }
  }

  // we cannot reach the end of the segment
  if (state === ParseRawPathSegmentState.regexp) {
    throw new Error(`Invalid segment: "${segment}"`)
  }

  if (
    buffer ||
    // an empty finished regexp enters this state but must also be consumed
    state === ParseRawPathSegmentState.modifier
  ) {
    consumeBuffer()
  }

  return [
    // here the segment is already a valid path segment
    segment,
    params,
    subSegments,
  ]
}

/**
 * Returns `paramName` without the characters the core path tokenizer rejects.
 * Reports a diagnostic if it changes or ends up empty.
 */
function validateParamName(paramName: string, segment: string): string {
  const validParamName = paramName.replace(INVALID_PARAM_NAME_CHARS_RE, '')
  if (validParamName !== paramName) {
    diagnostics.VUE_ROUTER_B0027({ paramName, segment, validParamName })
  }
  if (!validParamName) {
    diagnostics.VUE_ROUTER_B0028({ segment })
  }
  return validParamName
}

/**
 * Returns the regexp source if it can be used to match the param, `null`
 * otherwise.
 */
function validateParamRe(
  param: TreePathParam,
  re: string,
  segment: string
): string | null {
  let reason: string | undefined
  if (param.isSplat) {
    reason = 'splat params always match everything'
  } else {
    try {
      // escapes `/` in sources from `<route>` blocks
      re = new RegExp(re).source
      // matching the empty alternative gives back one entry per group
      const groups = new RegExp(re + '|').exec('')!.length - 1
      if (groups > 0) {
        reason = 'it contains capturing groups, use `(?:...)` instead'
      } else if (new RegExp(`^(?:${re})$`).test('')) {
        reason = 'it matches an empty value'
      }
    } catch (err: any) {
      reason = err.message
    }
  }

  if (reason) {
    diagnostics.VUE_ROUTER_B0023({
      paramName: param.paramName,
      segment,
      re,
      reason,
    })
    return null
  }

  // heuristic: misses regexps that only match `/` between other chars
  if (param.repeatable && new RegExp(`^(?:${re})$`).test('/')) {
    diagnostics.VUE_ROUTER_B0024({
      paramName: param.paramName,
      segment,
      re,
    })
  }

  return re
}

type PathParamEdits = Partial<
  Pick<TreePathParam, 'paramName' | 'parser' | 're'>
>

/**
 * Path param created by the parsers. `paramName`, `parser` and `re` are
 * accessors so the edits done in `extendRoutes()` are validated and kept. They
 * live on the prototype to keep fast properties, so a spread drops them: use
 * {@link ParsedPathParam.resolve} instead.
 */
class ParsedPathParam implements TreePathParam {
  type = 'path' as const
  modifier = ''
  optional = false
  repeatable = false
  isSplat = false

  #segment: string
  #values: Required<PathParamEdits> = {
    paramName: '',
    parser: null,
    re: null,
  }
  /**
   * Written by the setters. Shared by every copy resolved from the same param.
   */
  #edits: PathParamEdits = this.#values

  constructor(segment: string) {
    this.#segment = segment
  }

  #get<K extends keyof PathParamEdits>(key: K): TreePathParam[K] {
    return (key in this.#edits ? this.#edits : this.#values)[key]!
  }

  get paramName(): string {
    return this.#get('paramName')
  }

  set paramName(value: string) {
    this.#edits.paramName = validateParamName(value, this.#segment)
  }

  get parser(): string | null {
    return this.#get('parser')
  }

  set parser(value: string | null) {
    this.#edits.parser = value
  }

  get re(): string | null {
    return this.#get('re')
  }

  set re(value: string | null) {
    this.#edits.re =
      value == null ? value : validateParamRe(this, value, this.#segment)
  }

  /**
   * Sets the regexp found by a parser. Inline regexps are kept as written.
   * Static to keep this unvalidated write off the params given to users.
   *
   * @internal
   */
  static setParsedRe(param: ParsedPathParam, re: string) {
    param.#values.re = re
  }

  /**
   * Copies `param` with `changes`. The copy reads and writes its edits in
   * `edits`, so they apply over `changes` and survive new copies.
   */
  static resolve(
    param: TreePathParam,
    segment: string,
    changes: PathParamEdits,
    edits: Map<string, PathParamEdits>
  ): TreePathParam {
    const { paramName, parser, re } = param
    const copy = Object.assign(
      new ParsedPathParam(#segment in param ? param.#segment : segment),
      param
    )
    copy.#values = { paramName, parser, re, ...changes }
    let paramEdits = edits.get(paramName)
    if (!paramEdits) edits.set(paramName, (paramEdits = {}))
    copy.#edits = paramEdits
    return copy
  }
}
