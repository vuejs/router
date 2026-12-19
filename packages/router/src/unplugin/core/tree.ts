import { Score } from '../../experimental/route-resolver/matchers/path-score'
import { resolveOptions, type Options, type ResolvedOptions } from '../options'
import {
  CONVENTION_OVERRIDE_NAME,
  createTreeNodeValue,
  isTreePathParam,
  subSegmentsToRe,
  subSegmentsToScore,
  type PathSubSegment,
  type TreeNodeValueOptions,
  type TreeParam,
  type TreePathParam,
  type TreeQueryParam,
  type TreeQueryParser,
  isTreeQueryParam,
  type TreeHashParam,
} from './treeNodeValue'
import type { TreeNodeValue } from './treeNodeValue'
import type { CustomRouteBlock } from './customBlock'
import { ESCAPED_TRAILING_SLASH_RE } from './utils'
import type { RouteMeta } from '../../types'
import { diagnostics } from '../diagnostics'

/**
 * Parts used by MatcherPatternPathDynamic to match a route.
 *
 * @internal
 */
export type TreeNodeValueMatcherPart = Array<
  string | number | Array<string | number>
>

/**
 * Makes the `name` property required and a string. Used for readability
 *
 * @internal
 */
export type TreeNodeNamed = TreeNode & {
  name: Extract<TreeNode['name'], string>
}

export class TreeNode {
  /**
   * value of the node
   */
  value: TreeNodeValue

  /**
   * children of the node
   */
  children: Map<string, TreeNode> = new Map()

  /**
   * Parent node.
   */
  parent: TreeNode | undefined

  /**
   * Plugin options taken into account by the tree.
   */
  options: ResolvedOptions

  /**
   * File paths that use `definePage()` with runtime properties (meta, props, etc.) that require a `?definePage`
   * import at build time, with the `meta` keys whose values only exist at runtime. Tracked per-file to avoid race
   * conditions when multiple files (e.g. named views) map to the same node.
   */
  protected _needsDefinePageImport: Map<string, string[]> = new Map()

  /**
   * View names set by a `_parent` file. They take precedence over a sibling
   * file like `nested.vue`.
   *
   * @internal
   */
  _parentViews: Set<string> = new Set()

  /**
   * Whether at least one component file uses `definePage()` with runtime properties (meta, props, etc.) that require a
   * `?definePage` import at build time.
   */
  get needsDefinePageImport(): boolean {
    return this._needsDefinePageImport.size > 0
  }

  /**
   * Mark whether a file needs a `?definePage` import.
   *
   * @param filePath - file path of the page
   * @param needsImport - whether `definePage()` has properties that only exist at runtime
   * @param runtimeMetaKeys - `meta` keys whose values only exist at runtime
   */
  setDefinePageImport(
    filePath: string,
    needsImport: boolean,
    runtimeMetaKeys: string[] = []
  ) {
    if (needsImport) {
      this._needsDefinePageImport.set(filePath, runtimeMetaKeys)
    } else {
      this._needsDefinePageImport.delete(filePath)
    }
  }

  /**
   * Check if a specific file needs a `?definePage` import.
   */
  fileNeedsDefinePageImport(filePath: string): boolean {
    return this._needsDefinePageImport.has(filePath)
  }

  /**
   * Returns the file whose `definePage()` sets `meta[key]` to a value that
   * only exists at runtime and is not set at build time.
   *
   * @internal
   */
  getRuntimeMetaFile(key: string): string | undefined {
    if (
      this.value._metaReplaced ||
      Object.hasOwn(this.value.edits?.meta ?? {}, key)
    ) {
      return undefined
    }
    for (const [filePath, keys] of this._needsDefinePageImport) {
      if (keys.includes(key)) return filePath
    }
    return undefined
  }

  /**
   * Creates a new tree node.
   *
   * @param options - options shared by all nodes
   * @param pathSegment - path segment of this node e.g. `users` or `:id`
   * @param parent
   * @param valueOptions - how to parse `pathSegment`, only for this node
   */
  constructor(
    options: ResolvedOptions,
    pathSegment: string,
    parent?: TreeNode,
    valueOptions: TreeNodeValueOptions = options.pathParser
  ) {
    this.options = options
    this.parent = parent
    this.value = createTreeNodeValue(pathSegment, parent?.value, valueOptions)
  }

  /**
   * Adds a path to the tree. `path` cannot start with a `/`.
   *
   * @param path - path segment to insert. **It shouldn't contain the file extension**
   * @param filePath - file path, must be a file (not a folder)
   */
  insert(path: string, filePath: string): TreeNode {
    const { tail, segment, viewName, explicitView } = splitFilePath(path)

    // _parent.vue is set on the current node to handle nesting
    // similar to nested.vue when we have a folder nested/
    if (segment === '_parent' && !tail) {
      // the root is not a route: it cannot have a parent component
      if (this.isRoot()) {
        throw diagnostics.VUE_ROUTER_B0035({ routePath: path })
      }
      // a parent can't be matched, equivalent to name: false unless
      // overridden by the user
      this.value.setOverride(CONVENTION_OVERRIDE_NAME, { name: false })
      this.value.components.set(viewName, filePath)
      this._parentViews.add(viewName)
      return this
    }

    if (!this.children.has(segment)) {
      this.children.set(segment, new TreeNode(this.options, segment, this))
    }
    const child = this.children.get(segment)!

    // we reached the end of the filePath, therefore it's a component
    if (!tail) {
      // `foo.vue` is preferred over `foo@default.vue`, so an explicit
      // `@default` view only applies when no other file defines it
      const isRedundantDefaultView =
        explicitView &&
        viewName === 'default' &&
        child.value.components.has(viewName)
      if (!child._parentViews.has(viewName) && !isRedundantDefaultView) {
        child.value.components.set(viewName, filePath)
      }
    } else {
      return child.insert(tail, filePath)
    }
    return child
  }

  /**
   * Adds a path that has already been parsed to the tree. `path` cannot start with a `/`. This method is similar to
   * `insert` but the path argument should be already parsed. e.g. `users/:id` for a file named `users/[id].vue`.
   * An existing child with the same `path` is reused and keeps its children.
   *
   * @param path - path segment to insert, already parsed (e.g. users/:id)
   * @param filePath - file path, defaults to path for convenience and testing. `null` adds no component
   */
  insertParsedPath(path: string, filePath: string | null = path): TreeNode {
    let node = this.children.get(path)
    if (!node) {
      node = new TreeNode(this.options, path, this, {
        ...this.options.pathParser,
        format: 'path',
      })
      this.children.set(path, node)
    }

    if (filePath != null) {
      // TODO: allow a way to set the view name
      node.value.components.set('default', filePath)
    }

    return node
  }

  /**
   * Saves a custom route block for a specific file path. The file path is used
   * as a key. Some special file paths will have a lower or higher priority.
   *
   * @param filePath - file path where the custom block is located
   * @param routeBlock - custom block to set
   */
  setCustomRouteBlock(
    filePath: string,
    routeBlock: CustomRouteBlock | undefined
  ) {
    this.value.setOverride(filePath, routeBlock)
  }

  /**
   * Set the static `meta` extracted from the `definePage()` of a file.
   *
   * @param filePath - file path of the page
   * @param meta - static meta entries of `definePage()`
   */
  setDefinePageMeta(filePath: string, meta: CustomRouteBlock['meta']) {
    this.value.setDefinePageMeta(filePath, meta)
  }

  /**
   * Generator that yields all descendants without sorting.
   * Use with Array.from() for now, native .map() support in Node 22+.
   */
  *getChildrenDeep(): Generator<TreeNode> {
    for (const child of this.children.values()) {
      yield child
      yield* child.getChildrenDeep()
    }
  }

  /**
   * Comparator function for sorting TreeNodes.
   *
   * @internal
   */
  static compare(a: TreeNode, b: TreeNode): number {
    // for this case, ASCII, short list, it's better than Internation Collator
    // https://stackoverflow.com/questions/77246375/why-localecompare-can-be-faster-than-collator-compare
    return (
      a.path.localeCompare(b.path, 'en') ||
      // same path (e.g. sibling groups): the node with a page at that path
      // goes first, so a layout without one does not shadow it
      Number(b.hasPageAtOwnPath()) - Number(a.hasPageAtOwnPath()) ||
      a.value.rawSegment.localeCompare(b.value.rawSegment, 'en')
    )
  }

  /**
   * Whether a page renders at this node's full path: a matchable leaf, or a
   * child at the same path that has one.
   *
   * @internal
   */
  hasPageAtOwnPath(): boolean {
    if (!this.children.size) return this.isMatchable()
    return Array.from(this.children.values()).some(
      child => child.fullPath === this.fullPath && child.hasPageAtOwnPath()
    )
  }

  /**
   * Get the children of this node sorted by their path.
   */
  getChildrenSorted(): TreeNode[] {
    return Array.from(this.children.values()).sort(TreeNode.compare)
  }

  /**
   * Calls {@link getChildrenDeep} and sorts the result by path in the end.
   */
  getChildrenDeepSorted(): TreeNode[] {
    return Array.from(this.getChildrenDeep()).sort(TreeNode.compare)
  }

  /**
   * Delete a child node. If the child node has no more children and no
   * components, it will be deleted as well. This is used to recursively delete
   * empty nodes after removing a route.
   *
   * @param child - child node to delete
   */
  protected deleteChild(child: TreeNode): void {
    this.children.delete(child.value.rawSegment)
    // recursively delete empty parents
    if (!this.isRoot() && !this.hasComponents && this.children.size === 0) {
      this.delete()
    }
  }

  /**
   * Creates a copy of this node under another parent, without its children.
   * The parent is not modified. The copy shares the segment, components, and
   * overrides of this node, and its path, params, and score include the new
   * parent. Used to compute the paths of records copied under an alias.
   *
   * @param parent - new parent of the copy
   *
   * @internal
   */
  copyUnder(parent: TreeNode): TreeNode {
    const copy = new TreeNode(this.options, '', parent)
    copy.value = Object.assign(
      Object.create(Object.getPrototypeOf(this.value)),
      this.value,
      { parent: parent.value }
    )
    return copy
  }

  /**
   * Delete and detach itself from the tree.
   */
  delete(): void {
    if (this.isRoot()) {
      throw new Error('Cannot delete the root node.')
    }
    this.parent?.deleteChild(this)
    // clear link to parent so a repeated delete() is a no-op
    this.parent = undefined
  }

  /**
   * Removes all the children and resets this node to its initial state. Use it on the root node, e.g. before a full
   * rescan.
   */
  clear(): void {
    this.children.clear()
    this.value = createTreeNodeValue(
      this.value.rawSegment,
      this.parent?.value,
      this.options.pathParser
    )
    this._needsDefinePageImport.clear()
    this._parentViews.clear()
  }

  /**
   * Removes a view from this node along with the metadata its file contributed.
   * The node can survive if other views or children remain.
   *
   * @param viewName - name of the view to remove
   */
  protected removeView(viewName: string) {
    const filePath = this.value.components.get(viewName)
    this.value.components.delete(viewName)
    this._parentViews.delete(viewName)
    if (filePath != null) {
      this.setDefinePageImport(filePath, false)
      this.value.removeDefinePageMeta(filePath)
    }
  }

  /**
   * Remove a route from the tree. The path shouldn't start with a `/` but it can be a nested one. e.g. `foo/bar`.
   * The `path` should be relative to the page folder.
   *
   * @param path - path segment of the file
   */
  remove(path: string) {
    // TODO: rename remove to removeChild
    const { tail, segment, viewName } = splitFilePath(path)

    // nested/_parent.vue is stored in the nested/ node
    if (segment === '_parent' && !tail) {
      this.removeView(viewName)
      return
    }

    const child = this.children.get(segment)
    if (!child) {
      throw new Error(
        `Cannot Delete "${path}". "${segment}" not found at "${this.path}".`
      )
    }

    if (tail) {
      child.remove(tail)
    } else {
      // it can only be component because we only listen for removed files, not folders
      child.removeView(viewName)
    }

    // if the child doesn't create any route
    if (child.children.size === 0 && child.value.components.size === 0) {
      this.children.delete(segment)
    }
  }

  /**
   * Returns the route path of the node without parent paths. If the path was overridden, it returns the override.
   */
  get path() {
    return (
      this.value.overrides.path ??
      (this.parent?.isRoot() ? '/' : '') + this.value.pathSegment
    )
  }

  /**
   * Returns the route path of the node including parent paths.
   */
  get fullPath() {
    return this.value.fullPath
  }

  /**
   * Returns the alias of the node
   */
  get alias(): string[] {
    return this.value.alias
  }

  /**
   * Static `props` of each view, e.g. `{ default: true }`. Set with `props`
   * in `definePage()`, in a `<route>` block, or in `extendRoute()`. A value
   * set in `extendRoute()` applies to all the views.
   */
  get props(): Record<string, boolean> {
    return this.value.viewProps
  }

  /**
   * Object of components (filepaths) for this node.
   */
  get components() {
    return Object.fromEntries(this.value.components.entries())
  }

  /**
   * Does this node render any component?
   */
  get hasComponents() {
    return this.value.components.size > 0
  }

  /**
   * Returns the route name of the node. If the name was overridden, it returns the override.
   */
  get name() {
    const overrideName = this.value.overrides.name
    // allows passing a null or empty name so the route is not named
    // and isn't listed in the route map
    return overrideName === undefined
      ? this.options.getRouteName(this)
      : overrideName
  }

  /**
   * Static `meta` of the route, from `<route>` blocks, `extendRoute()`, and
   * the static values of `meta` in `definePage()`. Other `definePage()` meta
   * values, e.g. imported variables, only exist at runtime.
   */
  get meta(): Readonly<RouteMeta> {
    // copy so mutations do not leak into the cached overrides
    return { ...this.value.overrides.meta }
  }

  /**
   * Hash params declared by this node. Parent hash params are not inherited.
   */
  get hashParams(): TreeHashParam[] {
    return this.value.hashParams
  }

  /**
   * Inherited path and query params, followed by this node's hash params.
   */
  get params(): TreeParam[] {
    return [...this.pathParams, ...this.queryParams, ...this.hashParams]
  }

  /**
   * Array of route params coming from the path. It includes all the params
   * from the parents as well. Use `node.value.pathParams` for the ones
   * declared by this specific node.
   */
  get pathParams(): TreePathParam[] {
    return this._pathSegments.flat().filter(isTreePathParam)
  }

  /**
   * Array of query params extracted from definePage. It includes all the query
   * params from the parents as well. Use `node.value.queryParams` for the ones
   * declared by this specific node.
   */
  get queryParams(): TreeQueryParam[] {
    const params = [...this.value.queryParams]

    let node = this.parent
    // add all the query params from the parents
    while (node) {
      params.unshift(...node.value.queryParams)
      node = node.parent
    }

    return params
  }

  /**
   * Query parsers listed in `params.query.$parsers` by this node and its
   * parents, from parent to child.
   */
  get queryParsers(): TreeQueryParser[] {
    const parsers: TreeQueryParser[] = []
    let node: TreeNode | undefined = this
    while (node) {
      parsers.unshift(
        ...node.value.queryMatchers.filter(
          (matcher): matcher is TreeQueryParser => !isTreeQueryParam(matcher)
        )
      )
      node = node.parent
    }
    return parsers
  }

  /**
   * Sub segments of each path segment of this node and its parents, from
   * parent to child. It follows `path` overrides and stops at the first
   * absolute one. Index files, group files and empty paths add an empty
   * segment.
   */
  private get _pathSegments(): PathSubSegment[][] {
    const segments: PathSubSegment[][] = []
    let node: TreeNode | undefined = this

    while (node && !node.isRoot()) {
      const value: TreeNodeValue = node.value
      const pathSubSegments = value.pathSubSegments
      if (pathSubSegments.length) {
        segments.unshift(...pathSubSegments)
      } else if (
        node === this ||
        !value.isGroup() ||
        value.overrides.path != null
      ) {
        // index files, group files (like index files) and empty paths don't
        // add to the path but are scored. Group folders are not, so they don't
        // change the order of their children
        segments.unshift([])
      }
      // an absolute path drops everything above it from the url
      if (value.overrides.path?.startsWith('/')) break
      node = node.parent
    }

    return segments
  }

  /**
   * Generates a regexp based on this node and its parents. This regexp is used by the custom resolver
   */
  get regexp(): string {
    const segments = this._pathSegments.filter(
      subSegments => subSegments.length > 0
    )

    let re = ''
    let onlyOptionalParams = true
    for (var i = 0; i < segments.length; i++) {
      const subSegments = segments[i]!
      const segmentRe = subSegmentsToRe(subSegments)
      const subSegment = subSegments[0]
      const isOptionalSegment =
        subSegments.length === 1 &&
        subSegment != null &&
        isTreePathParam(subSegment) &&
        subSegment.optional
      onlyOptionalParams &&= isOptionalSegment
      // Ensure we add a connecting slash
      // if we already have something in the regexp and if the only part of
      // the segment is an optional param, then the / must be put inside the
      // non-capturing group
      if (
        // if we have a segment before or after
        (re || i < segments.length - 1) &&
        // if the only part of the segment is an optional (can be repeatable) param
        isOptionalSegment
      ) {
        re += `(?:\\/${
          // we remove the ? at the end because we add it later
          segmentRe.slice(0, -1)
        })?`
      } else {
        // a leading optional group already has its slash
        re += (re && !segmentRe.startsWith('(?:\\/') ? '\\/' : '') + segmentRe
      }
    }

    re =
      // Avoid adding a leading slash if the first segment
      // is an optional segment that already includes it
      (re.startsWith('(?:\\/') ? '' : '\\/') +
      re.replace(ESCAPED_TRAILING_SLASH_RE, '')

    // a trailing splat already matches any trailing slash
    const trailingSlash = !this.endsWithSplat && this.options.trailingSlash
    if (trailingSlash === 'always') {
      // the root path already ends with a slash
      if (re !== '\\/') {
        re =
          onlyOptionalParams && !re.startsWith('(?:\\/')
            ? // a single optional param: match / or /value/
              `\\/(?:${re.slice(2, -1)}\\/)?`
            : re + '\\/'
      }
    } else if (
      trailingSlash === 'ignore' ||
      (onlyOptionalParams && re.startsWith('(?:\\/'))
    ) {
      // with only optional params, match / when all params are absent. The
      // matcher rejects other trailing slashes.
      re += '\\/?'
    }

    return '/^' + re + (this.options.caseSensitive ? '$/' : '$/i')
  }

  /**
   * Score of the path used for sorting routes.
   */
  get score(): number[][] {
    // an empty segment is scored like a static one
    return this._pathSegments.map(subSegments =>
      subSegments.length ? subSegmentsToScore(subSegments) : [Score.Static]
    )
  }

  /**
   * True if the last segment of the path is a splat (catch-all) param e.g.
   * /some/thing/:path(.*). It includes parent segments, so an index child of a
   * splat also ends with it. Useful to compute the trailing slash behavior of
   * the route.
   */
  get endsWithSplat(): boolean {
    const lastSegment = this._pathSegments
      // find the last non-empty segment
      .findLast(subSegments => subSegments.length > 0)
      // and check if it's a splat param
      ?.at(-1)
    return !!lastSegment && isTreePathParam(lastSegment) && lastSegment.isSplat
  }

  /**
   * Whether the node needs `MatcherPatternPathDynamic` instead of
   * `MatcherPatternPathStatic`.
   */
  get isDynamicPath(): boolean {
    return this.pathParams.length > 0
  }

  /**
   * Returns an array of matcher parts that is consumed by
   * MatcherPatternPathDynamic to render the path.
   */
  get matcherPatternPathDynamicParts(): TreeNodeValueMatcherPart {
    const parts: TreeNodeValueMatcherPart = []

    for (const pathSubSegments of this._pathSegments) {
      const subSegments = pathSubSegments.map(segment =>
        typeof segment === 'string'
          ? segment
          : // param
            segment.isSplat
            ? 0
            : segment.re
              ? 2
              : 1
      )

      if (subSegments.length > 1) {
        parts.push(subSegments)
      } else if (subSegments.length === 1) {
        parts.push(subSegments[0]!)
      }
    }

    return parts
  }

  /**
   * Is this tree node matchable? A matchable node has at least one component
   * and a name.
   */
  isMatchable(): this is TreeNode & { name: string } {
    // a node is matchable if it has at least one component
    // and the name is not false
    return this.value.components.size > 0 && this.name !== false
  }

  /**
   * Returns whether this tree node is the root node of the tree.
   *
   * @returns true if the node is the root node
   */
  isRoot(): boolean {
    return (
      !this.parent && this.value.fullPath === '/' && !this.value.components.size
    )
  }

  /**
   * Returns whether this tree node has a name. This allows to coerce the type
   * of TreeNode
   */
  isNamed(): this is TreeNodeNamed {
    return !!this.name
  }

  toString(): string {
    return `${this.isRoot() ? '·' : this.value}${
      // either we have multiple names
      this.value.components.size > 1 ||
      // or we have one name and it's not default
      (this.value.components.size === 1 &&
        !this.value.components.get('default'))
        ? ` ⎈(${Array.from(this.value.components.keys()).join(', ')})`
        : ''
    }${this.needsDefinePageImport ? ' ⚑ definePage()' : ''}`
  }

  /**
   * Iterates over the tree in a breadth-first way. It first yields the direct
   * children of the node, then their children and so on. The order of the
   * children is not guaranteed.
   */
  *[Symbol.iterator](): Generator<TreeNode, void, unknown> {
    for (const [_name, child] of this.children) {
      yield child
    }
    // we need to traverse again in case the user removed a route
    for (const [_name, child] of this.children) {
      yield* child[Symbol.iterator]()
    }
  }
}

/**
 * Creates the root node of an empty route tree. The root node doesn't represent
 * a route. Add paths with `root.insert(routePath, filePath)` or use
 * {@link createRouteTree} to also track the inserted files.
 *
 * @param options - options shared by all nodes
 *
 * @example
 * ```ts
 * const root = createRootTreeNode(resolveOptions({ caseSensitive: true }))
 * const node = root.insert('users/[id]', '/app/pages/users/[id].vue')
 * node.fullPath // '/users/:id'
 * ```
 */
export function createRootTreeNode(options: ResolvedOptions): TreeNode {
  return new TreeNode(options, '')
}

/**
 * Options of {@link createRouteTree}.
 */
export interface CreateRouteTreeOptions extends Pick<
  Options,
  'getRouteName' | 'pathParser' | 'caseSensitive' | 'trailingSlash'
> {}

/**
 * Route tree built from files that are already known, see {@link createRouteTree}. It owns the mapping between the
 * inserted file paths and their nodes, which the structural {@link TreeNode} knows nothing about.
 */
export class RouteTree {
  /**
   * Root node of the tree. It doesn't represent a route.
   */
  readonly root: TreeNode

  /**
   * File paths inserted in the tree, mapped to the node that renders them.
   *
   * @internal
   */
  readonly files = new Map<string, TreeNode>()

  constructor(options: ResolvedOptions) {
    this.root = createRootTreeNode(options)
  }

  /**
   * Options shared by all the nodes of the tree.
   */
  get options() {
    return this.root.options
  }

  /**
   * Adds a path to the tree and tracks its file path.
   *
   * @param path - path segment to insert. **It shouldn't contain the file extension**
   * @param filePath - file path, must be a file (not a folder)
   */
  insert(path: string, filePath: string): TreeNode {
    const node = this.root.insert(path, filePath)
    this.files.set(filePath, node)
    return node
  }

  /**
   * Returns the tree node of the given file path.
   *
   * @param filePath - file path of the tree node to get
   */
  getChild(filePath: string) {
    return this.files.get(filePath)
  }

  /**
   * Removes the tree node of the given file path.
   *
   * @param filePath - file path of the tree node to remove
   */
  removeChild(filePath: string) {
    if (this.files.has(filePath)) {
      const node = this.files.get(filePath)!
      const components = node.value.components
      for (const [viewName, componentPath] of components) {
        if (componentPath === filePath) {
          components.delete(viewName)
          node._parentViews.delete(viewName)
          break
        }
      }

      node.setDefinePageImport(filePath, false)
      node.value.removeDefinePageMeta(filePath)
      this.files.delete(filePath)

      if (node.children.size === 0 && node.value.components.size === 0) {
        node.delete()
        for (const [key, mappedNode] of this.files) {
          if (mappedNode === node) {
            this.files.delete(key)
          }
        }
      }
    }
  }

  /**
   * Names of the params passed as props to the page file `filePath`. Empty
   * unless the view of the file has `props: true`. Includes the params of the
   * children of the route because they render inside the page.
   *
   * @param filePath - file path of the page
   */
  getPropParamNames(filePath: string): string[] {
    const names = new Set<string>()
    // extendRoute() can render the same file in other routes
    for (const node of this.root.getChildrenDeep()) {
      for (const [view, component] of node.value.components) {
        if (component !== filePath || !node.props[view]) continue
        for (const route of [node, ...node.getChildrenDeep()]) {
          for (const param of route.params) {
            names.add(param.paramName)
          }
        }
      }
    }
    return Array.from(names)
  }

  /**
   * Removes all the nodes, e.g. before a full rescan.
   */
  clear() {
    this.root.clear()
    this.files.clear()
  }

  get children() {
    return this.root.children
  }

  getChildrenSorted() {
    return this.root.getChildrenSorted()
  }

  getChildrenDeep() {
    return this.root.getChildrenDeep()
  }

  getChildrenDeepSorted() {
    return this.root.getChildrenDeepSorted()
  }

  *[Symbol.iterator](): Generator<TreeNode, void, unknown> {
    yield* this.root
  }
}

/**
 * Creates an empty route tree, for a framework that scans and watches the page
 * files itself. Add files with `insert(routePath, filePath)`, where
 * `routePath` is relative to the pages folder without the extension, and remove
 * them with `removeChild(filePath)`. Read the nodes to generate routes or
 * matchers, e.g. with {@link compileTreeNodeMatcher}.
 *
 * @param options - options of the tree
 *
 * @example
 * ```ts
 * const tree = createRouteTree({ caseSensitive: true })
 * const node = tree.insert('users/[id]', '/app/pages/users/[id].vue')
 * node.fullPath // '/users/:id'
 * ```
 */
export function createRouteTree(
  options: CreateRouteTreeOptions = {}
): RouteTree {
  return new RouteTree(resolveOptions(options))
}

/**
 * Files of a route node that no view uses because another file replaced them.
 *
 * @internal
 */
export interface ReplacedRouteFiles {
  /**
   * URL of the route.
   */
  fullPath: string
  /**
   * Files used by the views of the route.
   */
  used: string[]
  /**
   * Files that another file replaced in the same view (e.g. `nested.vue`
   * replaced by `nested/_parent.vue`). They are never used.
   */
  replaced: string[]
}

/**
 * Returns the routes with files that are never used because another file
 * replaced them in the same view.
 *
 * @param tree - route tree to scan
 */
export function collectReplacedFiles(tree: RouteTree): ReplacedRouteFiles[] {
  const filesByNode = new Map<TreeNode, string[]>()
  for (const [filePath, node] of tree.files) {
    filesByNode.set(node, [...(filesByNode.get(node) || []), filePath])
  }

  const result: ReplacedRouteFiles[] = []
  // walk the tree because routes deleted by extendRoute() stay in `tree.files`
  for (const node of tree.getChildrenDeepSorted()) {
    const files = filesByNode.get(node)
    if (!files) continue
    const used = [...node.value.components.values()]
    const replaced = files.filter(file => !used.includes(file))
    if (replaced.length) {
      result.push({ fullPath: node.fullPath, used, replaced })
    }
  }
  return result
}

/**
 * Splits a path into by finding the first '/' and returns the tail and segment. If it has an extension, it removes it.
 * If it contains a named view, it returns the view name as well (otherwise it's default).
 *
 * @param filePath - filePath to split
 */
function splitFilePath(filePath: string) {
  const slashPos = filePath.indexOf('/')
  let head = slashPos < 0 ? filePath : filePath.slice(0, slashPos)
  const tail = slashPos < 0 ? '' : filePath.slice(slashPos + 1)

  let segment = head
  let viewName = 'default'

  const namedSeparatorPos = segment.indexOf('@')
  const explicitView = namedSeparatorPos > 0

  if (explicitView) {
    viewName = segment.slice(namedSeparatorPos + 1)
    segment = segment.slice(0, namedSeparatorPos)
  }

  return {
    segment,
    tail,
    viewName,
    explicitView,
  }
}
