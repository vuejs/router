import { type RouteMeta } from '../../types'
import { isAbsolutePath } from '../utils'
import {
  type CustomRouteBlock,
  type CustomRouteBlockHashParamOptions,
  type CustomRouteBlockQueryParamOptions,
} from './customBlock'
import type { TreeNode } from './tree'
import { diagnostics } from '../diagnostics'

type JSONValue =
  | string
  | number
  | boolean
  | null
  | JSONValue[]
  | { [key: string]: JSONValue }

type WithJSONDefault<T> = Omit<T, 'default'> & { default?: JSONValue }

/**
 * Params accepted by {@link EditableTreeNode.addParams}. Unlike `definePage()`,
 * query and hash `default` values are JSON values serialized at build time.
 */
export interface EditableTreeNodeParams {
  path?: NonNullable<CustomRouteBlock['params']>['path']
  query?: {
    /**
     * Query parsers that read the whole query, in order. Replaces the list of
     * the route.
     */
    $parsers?: string[]
  } & Record<
    string,
    string | string[] | WithJSONDefault<CustomRouteBlockQueryParamOptions>
  >
  hash?: Record<
    string,
    string | WithJSONDefault<CustomRouteBlockHashParamOptions>
  >
}

/**
 * A route node that can be modified by the user. The tree can be iterated to be traversed.
 * @example
 * ```js
 * [...node] // creates an array of all the children
 * for (const child of node) {
 *   // do something with the child node
 * }
 * ```
 *
 * @experimental
 */
export class EditableTreeNode {
  private node: TreeNode
  // private _parent?: EditableTreeNode

  constructor(node: TreeNode) {
    this.node = node
  }

  /**
   * Remove and detach the current route node from the tree. Subsequently, its children will be removed as well.
   */
  delete() {
    return this.node.delete()
  }

  /**
   * Adds one route as a child of this route. Use it for routes that do not come from a page file, e.g. a route added
   * by a module. The route cannot use `definePage()`. If it was meant to be included, add it to the `routesFolder`
   * option. If this route already has a child with the same `path`, it is reused: it keeps its children and
   * `filePath` replaces its default component. This lets `beforeWriteFiles()` insert the same route each time it runs.
   *
   * @param path - URL path relative to the current route, e.g. `users/:id`. It is not a file name: it never creates
   * parent routes and `[id]` or `(group)` are not parsed (use {@link insertFile} for that). Use `''` for the index
   * route (`'index'` gives `/index`). A leading `/` makes the URL path absolute, but the new route is still a child of
   * this route in the tree.
   * @param filePath - path of the component file, `null` for a pass-through route without a component
   * @returns the editable route node
   */
  insertRoute(path: string, filePath: string | null): EditableTreeNode {
    // adapt paths as they should match a file system
    let addBackLeadingSlash = false
    if (isAbsolutePath(path)) {
      // at the root of the tree, the path is relative to the root so we remove
      // the leading slash
      path = path.slice(1)
      // but in other places we need to instruct the path is at the root so we change it afterwards
      addBackLeadingSlash = !this.node.isRoot()
    }
    // TODO: if options.experimental.paramParsers, should insert the raw path as [thing]
    // and warn if a path contains a :
    const node = this.node.insertParsedPath(path, filePath)
    const editable = new EditableTreeNode(node)
    if (addBackLeadingSlash) {
      editable.path = '/' + node.path
    }
    return editable
  }

  /**
   * Alias of {@link insertRoute}.
   *
   * @deprecated Use {@link insertRoute} to add one route from a URL path, or {@link insertFile} to add a file with
   * the conventions of the pages folder.
   */
  insert(path: string, filePath: string | null): EditableTreeNode {
    return this.insertRoute(path, filePath)
  }

  /**
   * Adds a file like a page file of the `routesFolder`, relative to this route. Each segment of `routePath` creates
   * or reuses a route: missing parents are pass-through routes, existing ones keep their children. `[id]`,
   * `(group)`, named views (`@name`), `_parent` and dot nesting are handled like in page files. A `_parent` file must
   * be inside a route: it is rejected at the root. The route cannot use `definePage()` and is not watched: `filePath`
   * can be the file of a scanned page without side effects.
   *
   * @param routePath - path of the file relative to this route, without the extension, e.g. `users/[id]`. It cannot
   * start with a `/`.
   * @param filePath - path of the component file
   * @returns the editable route node of the file
   */
  insertFile(routePath: string, filePath: string): EditableTreeNode {
    if (isAbsolutePath(routePath)) {
      throw diagnostics.VUE_ROUTER_B0034({
        routePath,
        fullPath: this.node.fullPath,
      })
    }
    return new EditableTreeNode(this.node.insert(routePath, filePath))
  }

  /**
   * Get an editable version of the parent node if it exists.
   */
  get parent() {
    return this.node.parent && new EditableTreeNode(this.node.parent)
  }

  /**
   * Return a Map of the files associated to the current route. The key of the map represents the name of the view (Vue
   * Router feature) while the value is the **resolved** file path.
   * By default, the name of the view is `default`.
   */
  get components() {
    return this.node.value.components
  }

  /**
   * Alias for `route.components.get('default')`.
   */
  get component() {
    return this.node.value.components.get('default')
  }

  /**
   * Name of the route. Note that **all routes are named** but when the final `routes` array is generated, routes
   * without a `component` will not include their `name` property to avoid accidentally navigating to them and display
   * nothing.
   * @see {@link isPassThrough}
   */
  get name(): string | false {
    return this.node.name
  }

  /**
   * Override the route name. If not provided, the name will be generated based
   * on the file path. Can be set to `false` to make the route _anonymous_
   * which removes it from types and make the route unmatchable.
   */
  set name(name: string | undefined | false) {
    this.node.value.addEditOverride({ name })
  }

  /**
   * Whether the route is a pass-through route. A pass-through route is a route that does not have a component and is
   * used to group other routes under the same prefix `path` and/or `meta` properties.
   */
  get isPassThrough() {
    return this.node.value.components.size === 0
  }

  /**
   * Meta property of the route as an object. Note this property is readonly and will be serialized as JSON. It
   * contains the meta properties defined with `<route>` blocks and the static values of `meta` in `definePage()`.
   * Values that only exist at runtime, e.g. imported variables, are missing and warn when read.
   */
  get meta(): Readonly<RouteMeta> {
    const { node } = this
    return new Proxy(node.meta, {
      get(target, key, receiver) {
        const filePath = typeof key === 'string' && node.getRuntimeMetaFile(key)
        if (filePath) {
          diagnostics.VUE_ROUTER_B0039({ key: key as string, filePath })
        }
        return Reflect.get(target, key, receiver)
      },
    })
  }

  /**
   * Override the meta property of the route. This will discard any other meta property defined with `<route>` blocks,
   * `definePage()`, or through other means. If you want to keep the existing meta properties, use `addToMeta`.
   * @see {@link addToMeta}
   */
  set meta(meta: RouteMeta) {
    this.node.value._metaReplaced = true
    this.node.value.removeOverride('meta')
    this.node.value.setEditOverride('meta', meta)
  }

  /**
   * Add meta properties to the route keeping the existing ones. The passed object will be deeply merged with the
   * existing meta object if any. Note that the meta property is later on serialized as JSON so you can't pass functions
   * or any other non-serializable value.
   */
  addToMeta(meta: Partial<RouteMeta>) {
    this.node.value.addEditOverride({ meta })
  }

  /**
   * `props` of each view, e.g. `{ default: true }`.
   */
  get props(): Readonly<Record<string, boolean>> {
    return this.node.props
  }

  /**
   * Pass the params as props to all the views of the route (`true`), or no
   * props (`false`). Takes precedence over `props` in `definePage()` and in
   * `<route>` blocks.
   */
  set props(props: boolean) {
    this.node.value.setEditOverride('props', props)
  }

  /**
   * Path of the route without parent paths.
   */
  get path() {
    return this.node.path
  }

  /**
   * Override the path of the route. You must ensure `params` match with the existing path.
   */
  set path(path: string) {
    // automatically prefix the path with `/` if the route is at the root of the tree
    // that matches the behavior of node.insert('path', 'file.vue') that also adds it
    if (
      (!this.node.parent || this.node.parent.isRoot()) &&
      !isAbsolutePath(path)
    ) {
      path = '/' + path
    }
    this.node.value.addEditOverride({ path })
  }

  /**
   * Alias of the route.
   */
  get alias() {
    // copy so mutations do not leak into the cached overrides
    return this.node.value.overrides.alias?.slice()
  }

  /**
   * Add an alias to the route.
   *
   * @param alias - Alias to add to the route
   */
  addAlias(alias: CustomRouteBlock['alias']) {
    this.node.value.addEditOverride({ alias })
  }

  /**
   * Merges `params` into the params of the route. Same shape as
   * `definePage({ params })`, except that `default` values must be JSON
   * serializable: they are serialized into the generated code. `path` and
   * `query` merge by param name: a new param is added, a param with the same
   * name is replaced. `hash` replaces the hash param of the route.
   *
   * @param params - params to merge
   */
  addParams(params: EditableTreeNodeParams) {
    this.node.value.addEditOverride({
      params: {
        ...params,
        query:
          params.query &&
          serializeParamDefaults(params.query, 'query', this.node.fullPath),
        // hash params never have arrays
        hash:
          params.hash &&
          (serializeParamDefaults(
            params.hash,
            'hash',
            this.node.fullPath
          ) as NonNullable<CustomRouteBlock['params']>['hash']),
      },
    })
  }

  /**
   * Array of the route params and all of its parent's params. Note that
   * changing the params will not update the path, you need to update both.
   */
  get params() {
    return this.node.pathParams
  }

  /**
   * Path of the route including parent paths.
   */
  get fullPath() {
    return this.node.fullPath
  }

  /**
   * Computes an array of EditableTreeNode from the current node. Differently from iterating over the tree, this method
   * **only returns direct children**.
   */
  get children(): EditableTreeNode[] {
    return [...this.node.children.values()].map(
      node => new EditableTreeNode(node)
    )
  }

  /**
   * DFS traversal of the tree.
   * @example
   * ```ts
   * for (const node of tree) {
   *   // ...
   * }
   * ```
   */
  *traverseDFS(): Generator<EditableTreeNode, void, unknown> {
    // The root node is not a route, so we skip it
    if (!this.node.isRoot()) {
      yield this
    }
    for (const [_name, child] of this.node.children) {
      yield* new EditableTreeNode(child).traverseDFS()
    }
  }

  *[Symbol.iterator](): Generator<EditableTreeNode, void, unknown> {
    yield* this.traverseBFS()
  }

  /**
   * BFS traversal of the tree as a generator.
   *
   * @example
   * ```ts
   * for (const node of tree) {
   *   // ...
   * }
   * ```
   */
  *traverseBFS(): Generator<EditableTreeNode, void, unknown> {
    for (const [_name, child] of this.node.children) {
      yield new EditableTreeNode(child)
    }
    // we need to traverse again in case the user removed a route
    for (const [_name, child] of this.node.children) {
      yield* new EditableTreeNode(child).traverseBFS()
    }
  }
}

/**
 * Serializes the JSON `default` values of query or hash params into source
 * code. Throws `VUE_ROUTER_B0037` when a value is not JSON serializable.
 */
function serializeParamDefaults(
  params: NonNullable<
    EditableTreeNodeParams['query'] | EditableTreeNodeParams['hash']
  >,
  paramType: 'query' | 'hash',
  fullPath: string
): Record<string, string | string[] | CustomRouteBlockQueryParamOptions> {
  const serialized: Record<
    string,
    string | string[] | CustomRouteBlockQueryParamOptions
  > = {}
  for (const [paramName, config] of Object.entries(params)) {
    // strings and the `$parsers` list have no default
    if (typeof config === 'string' || Array.isArray(config)) {
      serialized[paramName] = config
      continue
    }

    const { default: value, ...options } = config
    let source: string | undefined
    if (value !== undefined) {
      try {
        source = JSON.stringify(value)
      } catch (cause) {
        throw diagnostics.VUE_ROUTER_B0037({
          paramName,
          paramType,
          fullPath,
          cause,
        })
      }
      if (source === undefined) {
        throw diagnostics.VUE_ROUTER_B0037({ paramName, paramType, fullPath })
      }
    }
    serialized[paramName] = { ...options, default: source }
  }
  return serialized
}
