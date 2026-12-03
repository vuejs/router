import { resolveOptions, type Options } from '../options'
import { PrefixTree, type TreeNode } from './tree'
import { asRoutePath } from './utils'

/**
 * Folder that contains page files, see {@link CreateRouteTreeOptions.roots}.
 */
export interface RouteTreeRoot {
  /**
   * Path of the folder. File paths given to the tree must start with it.
   */
  src: string

  /**
   * Prefix added to the route path of each file, e.g. `admin/`.
   *
   * @default `''`
   */
  path?: string
}

/**
 * Options of {@link createRouteTree}.
 */
export interface CreateRouteTreeOptions extends Pick<
  Options,
  | 'extensions'
  | 'getRouteName'
  | 'pathParser'
  | 'caseSensitive'
  | 'trailingSlash'
> {
  /**
   * Folders that contain the page files, from the highest to the lowest
   * priority. A file shadows the files of lower priority folders that render
   * the same view of the same route, until it is removed.
   */
  roots: Array<string | RouteTreeRoot>

  /**
   * Suffixes between the file name and its extension, e.g. `client` for
   * `about.client.vue`. They are removed from the route path and kept in
   * {@link RouteTreeFile.mode}. Files with different modes do not shadow each
   * other.
   *
   * @default `[]`
   */
  modes?: string[]
}

/**
 * File of a {@link RouteTree}.
 */
export interface RouteTreeFile {
  /**
   * Path of the file, as given to {@link RouteTree.addFile}.
   */
  filePath: string

  /**
   * Path of the file in the tree, without the extension or the mode, e.g.
   * `users/[id]`.
   */
  routePath: string

  /**
   * Index of the root of the file in {@link CreateRouteTreeOptions.roots}.
   * Lower values have a higher priority.
   */
  priority: number

  /**
   * Mode found in the file name, see {@link CreateRouteTreeOptions.modes}.
   */
  mode: string | undefined

  /**
   * Name of the view rendered by the file, e.g. `aside` for `index@aside.vue`.
   */
  viewName: string

  /**
   * Node of the route rendered by the file.
   */
  node: TreeNode

  /**
   * `false` when a file with a higher priority renders the same view with the
   * same mode. The node only renders active files.
   */
  active: boolean
}

/**
 * Route tree built from a list of files, see {@link createRouteTree}.
 */
export interface RouteTree {
  /**
   * Root node of the tree. It is not a route: iterate `root.children`.
   */
  readonly root: TreeNode

  /**
   * Files of the tree, by file path.
   */
  readonly files: ReadonlyMap<string, RouteTreeFile>

  /**
   * Adds a file to the tree. Adding it again updates it.
   *
   * @param filePath - path of the file, inside one of the roots
   * @returns the file, or `undefined` if it is not inside a root
   */
  addFile(filePath: string): RouteTreeFile | undefined

  /**
   * Removes a file from the tree. A file it shadowed becomes active again.
   * Nodes left without files or children are removed.
   *
   * @param filePath - path of the file
   * @returns whether the file was in the tree
   */
  removeFile(filePath: string): boolean

  /**
   * Returns the files of a node, active ones first.
   *
   * @param node - node of the tree
   */
  getNodeFiles(node: TreeNode): RouteTreeFile[]

  /**
   * Removes all the files.
   */
  clear(): void
}

interface InternalFile extends RouteTreeFile {
  order: number
}

const TRAILING_SLASHES_RE = /\/+$/

function compareFiles(a: InternalFile, b: InternalFile) {
  return Number(b.active) - Number(a.active) || compareCandidates(a, b)
}

function compareCandidates(a: InternalFile, b: InternalFile) {
  return a.priority - b.priority || a.order - b.order
}

/**
 * Creates a route tree from file paths that are already known, e.g. given by
 * a framework that scans and watches the files itself. The tree uses the
 * conventions of file-based routing. Read its nodes to generate routes, types
 * or matchers, e.g. with {@link compileTreeNodeMatcher}.
 *
 * @param options - options of the tree
 *
 * @example
 * ```ts
 * const tree = createRouteTree({ roots: ['/app/pages'], modes: ['client'] })
 * tree.addFile('/app/pages/users/[id].client.vue')
 * const users = tree.root.children.get('users')!
 * const file = tree.getNodeFiles(users.children.get('[id]')!)[0]
 * file.mode // 'client'
 * file.node.fullPath // '/users/:id'
 * ```
 */
export function createRouteTree(options: CreateRouteTreeOptions): RouteTree {
  const { roots: rawRoots, modes = [], ...treeOptions } = options
  const resolvedOptions = resolveOptions(treeOptions)
  const roots = rawRoots.map((root, priority) => {
    const { src, path = '' } = typeof root === 'string' ? { src: root } : root
    return {
      src: src.replace(TRAILING_SLASHES_RE, ''),
      path,
      priority,
      extensions: resolvedOptions.extensions,
    }
  })
  // the most specific root wins
  const rootsBySpecificity = roots.toSorted(
    (a, b) => b.src.length - a.src.length || a.priority - b.priority
  )
  const modeSuffixes = modes.map(mode => '.' + mode)

  const tree = new PrefixTree(resolvedOptions)
  const files = new Map<string, InternalFile>()
  const nodeFiles = new Map<TreeNode, Set<InternalFile>>()
  let order = 0

  function updateView(node: TreeNode, viewName: string) {
    const candidates = [...(nodeFiles.get(node) ?? [])]
      .filter(file => file.viewName === viewName)
      .sort(compareCandidates)
    const winners = new Set<string | undefined>()
    for (const file of candidates) {
      file.active = !winners.has(file.mode)
      winners.add(file.mode)
    }
    if (candidates[0]) {
      node.value.components.set(viewName, candidates[0].filePath)
    } else {
      node.value.components.delete(viewName)
    }
  }

  function removeFile(filePath: string) {
    const file = files.get(filePath)
    if (!file) return false
    const { node } = file
    files.delete(filePath)
    tree.map.delete(filePath)
    node.setDefinePageImport(filePath, false)
    const siblings = nodeFiles.get(node)!
    siblings.delete(file)
    if (!siblings.size) nodeFiles.delete(node)
    updateView(node, file.viewName)
    if (node !== tree && !node.hasComponents && !node.children.size) {
      node.delete()
    }
    return true
  }

  return {
    root: tree,
    files,

    addFile(filePath) {
      const root = rootsBySpecificity.find(root =>
        filePath.startsWith(root.src + '/')
      )
      if (!root) return

      removeFile(filePath)

      let routePath = asRoutePath(root, filePath)
      const modeSuffix = modeSuffixes.find(suffix => routePath.endsWith(suffix))
      if (modeSuffix) routePath = routePath.slice(0, -modeSuffix.length)

      const node = tree.insert(routePath, filePath)
      let viewName = 'default'
      for (const [name, componentPath] of node.value.components) {
        if (componentPath === filePath) viewName = name
      }

      const file: InternalFile = {
        filePath,
        routePath,
        priority: root.priority,
        mode: modeSuffix?.slice(1),
        viewName,
        node,
        active: true,
        order: order++,
      }
      files.set(filePath, file)
      let siblings = nodeFiles.get(node)
      if (!siblings) nodeFiles.set(node, (siblings = new Set()))
      siblings.add(file)
      updateView(node, viewName)

      return file
    },

    removeFile,

    getNodeFiles(node) {
      return [...(nodeFiles.get(node) ?? [])].sort(compareFiles)
    },

    clear() {
      tree.children.clear()
      tree.map.clear()
      files.clear()
      nodeFiles.clear()
    },
  }
}
