import { expect, describe, it } from 'vitest'
import { createRootTreeNode, createRouteTree, RouteTree } from './tree'
import { DEFAULT_OPTIONS, resolveOptions } from '../options'
import { EditableTreeNode } from './extendRoutes'
import { mockWarn } from '../../tests/vitest-mock-warn'

/**
 * Finds a route like users do in `beforeWriteFiles()`.
 */
function findRoute(root: EditableTreeNode, name: string): EditableTreeNode {
  const route = [...root].find(route => route.name === name)
  expect(route).toBeDefined()
  return route!
}

describe('EditableTreeNode', () => {
  mockWarn()

  const RESOLVED_OPTIONS = resolveOptions({
    ...DEFAULT_OPTIONS,
    caseSensitive: true,
  })
  it('creates an editable tree node', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    expect(editable.children).toEqual([])
  })

  it('reflects changes made on the tree', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    tree.insert('foo', 'file.vue')
    expect(editable.children).toHaveLength(1)
    expect(editable.children[0]?.path).toBe('/foo')
  })

  it('reflects changes made on the editable tree', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute('foo', 'file.vue')
    expect(tree.children.size).toBe(1)
    expect(tree.children.get('foo')?.path).toBe('/foo')
  })

  describe('insertRoute()', () => {
    it('creates one node for a nested path', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = new EditableTreeNode(tree).insertRoute(
        '/admin/dashboard',
        'dashboard.vue'
      )

      expect(tree.children.size).toBe(1)
      expect(node.children).toEqual([])
      expect(node.fullPath).toBe('/admin/dashboard')
      expect(node.component).toBe('dashboard.vue')
    })

    it('creates a pass-through node with a null file', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))
      const node = root.insertRoute('admin', null)
      node.insertRoute('users', 'users.vue')

      expect(node.isPassThrough).toBe(true)
      expect(node.children[0]?.fullPath).toBe('/admin/users')
    })

    it('keeps the children of an existing route', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)
      root.insertRoute('admin', 'a.vue').insertRoute('users', 'users.vue')

      const node = root.insertRoute('/admin', 'b.vue')

      expect(tree.children.size).toBe(1)
      expect(node.component).toBe('b.vue')
      expect(node.children.map(child => child.fullPath)).toEqual([
        '/admin/users',
      ])
    })

    it('keeps the component of an existing route with a null file', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))
      root.insertRoute('admin', 'admin.vue')

      expect(root.insertRoute('admin', null).component).toBe('admin.vue')
    })

    it('keeps the children of a route created by a file', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/users', 'admin/users.vue')

      const node = new EditableTreeNode(tree).insertRoute('admin', 'admin.vue')

      expect(node.component).toBe('admin.vue')
      expect(node.children.map(child => child.fullPath)).toEqual([
        '/admin/users',
      ])
    })

    it('keeps an absolute path in a nested route', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))
      const parent = root.insertRoute('parent', 'parent.vue')

      expect(parent.insertRoute('/abs', 'abs.vue').fullPath).toBe('/abs')
    })

    it('is aliased by the deprecated insert()', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

      expect(root.insert('a/b', null).isPassThrough).toBe(true)
      expect(root.children).toHaveLength(1)
    })
  })

  describe('insertFile()', () => {
    it('creates pass-through parents', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)

      const leaf = root.insertFile('admin/dashboard', 'dashboard.vue')

      const admin = root.children[0]!
      expect(root.children).toHaveLength(1)
      expect(admin.fullPath).toBe('/admin')
      expect(admin.isPassThrough).toBe(true)
      expect(leaf.fullPath).toBe('/admin/dashboard')
      expect(leaf.component).toBe('dashboard.vue')
    })

    it('parses params and dot nesting like page files', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

      const user = root.insertFile('users.[id]', 'user.vue')

      expect(user.fullPath).toBe('/users/:id')
      expect(user.params).toMatchObject([{ paramName: 'id' }])
    })

    it('adds no path segment for a group', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

      const child = root.insertFile('(group)/child', 'child.vue')

      expect(child.fullPath).toBe('/child')
      expect(child.name).toBe('/(group)/child')
    })

    it('handles named views and _parent like page files', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

      const index = root.insertFile('admin/index@aside', 'aside.vue')
      const admin = root.insertFile('admin/_parent', 'admin.vue')

      expect(index.components.get('aside')).toBe('aside.vue')
      expect(index.component).toBeUndefined()
      expect(admin.fullPath).toBe('/admin')
      expect(admin.component).toBe('admin.vue')
    })

    it('rejects a root _parent', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)

      expect(() => root.insertFile('_parent', 'layout.vue')).toThrow(/root/)
      expect('VUE_ROUTER_B0035').toHaveBeenWarned()
      expect(tree.isRoot()).toBe(true)
      expect(root.children).toEqual([])
    })

    it('reuses existing nodes and keeps their children', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/users', 'admin/users.vue')
      const root = new EditableTreeNode(tree)

      root.insertFile('admin/settings', 'settings.vue')
      root.insertFile('admin', 'admin.vue')

      expect(tree.children.size).toBe(1)
      const admin = root.children[0]!
      expect(admin.component).toBe('admin.vue')
      expect(admin.children.map(child => child.fullPath).sort()).toEqual([
        '/admin/settings',
        '/admin/users',
      ])
    })

    it('inserts relative to a nested route', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))
      const parent = root.insertRoute('parent', 'parent.vue')

      const leaf = parent.insertFile('a/[id]', 'leaf.vue')

      expect(leaf.fullPath).toBe('/parent/a/:id')
      expect(parent.children.map(child => child.fullPath)).toEqual([
        '/parent/a',
      ])
    })

    it('rejects an absolute path', () => {
      const root = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

      expect(() => root.insertFile('/admin', 'admin.vue')).toThrow(/relative/)
      expect('VUE_ROUTER_B0034').toHaveBeenWarned()
    })

    it('is not removed with the scanned page of the same file', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree.root)
      tree.insert('index', 'pages/index.vue')
      root.insertFile('home', 'pages/index.vue')

      tree.removeChild('pages/index.vue')

      expect(
        root.children.map(child => [child.fullPath, child.component])
      ).toEqual([['/home', 'pages/index.vue']])
    })
  })

  it('sets the props of all the views over the files', () => {
    const tree = createRouteTree()
    const node = tree.insert('users', 'users.vue')
    tree.insert('users@aside', 'users@aside.vue')
    node.setCustomRouteBlock('users.vue', { props: true })
    const route = new EditableTreeNode(node)

    route.props = false

    expect(route.props).toEqual({ default: false, aside: false })
  })

  it('names an inserted index path like any static path', () => {
    const editable = new EditableTreeNode(createRootTreeNode(RESOLVED_OPTIONS))

    const node = editable.insertRoute('index', 'index.vue')
    expect(node.fullPath).toBe('/index')
    expect(node.name).toBe('/index')
  })

  it('can unset a route name with false', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    const node = editable.insertRoute('foo', 'foo.vue')
    expect(node.name).toBeTruthy()

    // false unsets the name so the route is excluded from the route map
    node.name = false
    expect(node.name).toBe(false)

    // a string overrides it
    node.name = 'bar'
    expect(node.name).toBe('bar')

    // undefined is ignored: the previously set name is kept (not reset)
    node.name = undefined
    expect(node.name).toBe('bar')
  })

  it('removes parent when deleting last child of a non-matchable node', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)

    const editable = new EditableTreeNode(tree)
    editable.insertRoute('about', 'about.vue')
    const toDelete = editable.insertRoute('a/b/c', 'a/b/c.vue')

    expect(tree.children.size).toBe(2)
    toDelete.delete()
    expect(tree.children.size).toBe(1)
    expect(tree.children.has('a')).toBe(false)
    expect(tree.children.has('about')).toBe(true)
    // repeatedly deleting a node should not throw
    expect(() => toDelete.delete()).not.toThrow()
  })

  it('can nest routes', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    const node = editable.insertRoute('foo', 'file.vue')
    node.insertRoute('bar/nested', 'file.vue')
    expect(tree.children.size).toBe(1)
    expect(node.children.length).toBe(1)
    expect(node.fullPath).toBe('/foo')
    expect(node.path).toBe('/foo')
    expect(node.children.at(0)?.path).toBe('bar/nested')
    expect(node.children.at(0)?.fullPath).toBe('/foo/bar/nested')
  })

  it('adds params', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id', 'file.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get(':id')!
    expect(child.fullPath).toBe('/:id')
    expect(child.path).toBe('/:id')
    expect(child.params).toMatchObject([
      {
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        parser: null,
        isSplat: false,
      },
    ])
  })

  it('adds params with modifiers', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id+', 'file.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get(':id+')!
    expect(child.fullPath).toBe('/:id+')
    expect(child.path).toBe('/:id+')
    expect(child.params).toMatchObject([
      {
        paramName: 'id',
        parser: null,
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
      },
    ])
  })

  it('can have multiple params', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':foo/:bar', 'file.vue')
    expect(tree.children.size).toBe(1)
    const node = tree.children.get(':foo/:bar')!
    expect(node.fullPath).toBe('/:foo/:bar')
    expect(node.path).toBe('/:foo/:bar')
    expect(node.params).toMatchObject([
      {
        paramName: 'foo',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
      {
        paramName: 'bar',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
    ])
  })

  it('can have multiple params with modifiers', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':foo/:bar+/:p-:o(\\d+)', 'file.vue')
    expect(tree.children.size).toBe(1)
    const node = tree.children.get(':foo/:bar+/:p-:o(\\d+)')!
    expect(node.fullPath).toBe('/:foo/:bar+/:p-:o(\\d+)')
    expect(node.path).toBe('/:foo/:bar+/:p-:o(\\d+)')
    expect(node.params).toMatchObject([
      {
        paramName: 'foo',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
      {
        paramName: 'bar',
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
      },
      {
        paramName: 'p',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
      {
        paramName: 'o',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
    ])
  })

  it('keeps renames of params with a declared parser or regexp', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const root = new EditableTreeNode(tree)
    tree
      .insert('[a]', 'a.vue')
      .setCustomRouteBlock('a.vue', { params: { path: { a: 'int' } } })
    const nodeB = tree.insert('[b]', 'b.vue')
    nodeB.setCustomRouteBlock('b.vue', {
      params: { path: { b: { re: '\\d+' } } },
    })
    const withParser = findRoute(root, '/[a]')
    const withRe = findRoute(root, '/[b]')

    withParser.params[0]!.paramName = 'renamedA'
    withRe.params[0]!.paramName = 'renamedB'
    expect(withParser.params).toMatchObject([
      { paramName: 'renamedA', parser: 'int' },
    ])
    // the declared regexp is still applied after the rename
    expect(withRe.params).toMatchObject([{ paramName: 'renamedB', re: '\\d+' }])
    expect(nodeB.regexp).toBe('/^\\/(\\d+)$/')
  })

  it('merges params by name', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('users/[id]', 'users/[id].vue')
    node.setCustomRouteBlock('users/[id].vue', {
      params: { query: { page: 'int', q: {} } },
    })
    const route = new EditableTreeNode(node)

    route.addParams({ path: { id: 'int' }, query: { page: 'bool' } })
    route.addParams({ hash: { section: {} } })

    expect(node.params).toMatchObject([
      { type: 'path', paramName: 'id', parser: 'int' },
      { type: 'query', paramName: 'page', parser: 'bool' },
      { type: 'query', paramName: 'q' },
      { type: 'hash', paramName: 'section' },
    ])
  })

  it('replaces the hash param', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('docs', 'docs.vue')
    node.setCustomRouteBlock('docs.vue', {
      params: { hash: { section: {} } },
    })

    new EditableTreeNode(node).addParams({ hash: { tab: 'int' } })

    expect(node.hashParams).toMatchObject([{ paramName: 'tab', parser: 'int' }])
  })

  it('serializes JSON default values in addParams', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('search', 'search.vue')
    new EditableTreeNode(node).addParams({
      query: {
        page: { parser: 'int', default: 1 },
        sort: { default: 'popular' },
        flags: { default: ['a', 'b'] },
        filters: { default: { tab: 'all' } },
      },
      hash: { section: { default: 'intro' } },
    })

    expect(node.params).toMatchObject([
      { type: 'query', paramName: 'page', defaultValue: '1' },
      { type: 'query', paramName: 'sort', defaultValue: '"popular"' },
      { type: 'query', paramName: 'flags', defaultValue: '["a","b"]' },
      { type: 'query', paramName: 'filters', defaultValue: '{"tab":"all"}' },
      { type: 'hash', paramName: 'section', defaultValue: '"intro"' },
    ])
  })

  it('throws a diagnostic when an addParams default is not JSON serializable', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('search', 'search.vue')

    expect(() =>
      new EditableTreeNode(node).addParams({
        query: {
          page: {
            parser: 'int',
            default: (() => 1) as never,
          },
        },
      })
    ).toThrow(/default value of the query param "page".*JSON serializable/)
    expect('VUE_ROUTER_B0037').toHaveBeenWarned()
  })

  it('keeps the serialization error as the diagnostic cause', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('search', 'search.vue')
    const circular: Record<string, unknown> = {}
    circular.self = circular

    let thrown: unknown
    try {
      new EditableTreeNode(node).addParams({
        query: {
          page: {
            parser: 'int',
            default: circular as never,
          },
        },
      })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toMatchObject({
      name: 'VUE_ROUTER_B0037',
      cause: expect.any(Error),
    })
    expect('VUE_ROUTER_B0037').toHaveBeenWarned()
  })

  it('keeps param renames after other edits', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const root = new EditableTreeNode(tree)
    const parent = tree.insert('[a]', '[a].vue')
    parent.setCustomRouteBlock('[a].vue', { params: { path: { a: 'int' } } })
    const node = tree.insert('[a]/[b]', '[a]/[b].vue')
    node.setCustomRouteBlock('[a]/[b].vue', { path: ':b(\\d+)' })
    const route = findRoute(root, '/[a]/[b]')

    route.params[0]!.paramName = 'renamedA'
    route.params[1]!.paramName = 'renamedB'
    route.addToMeta({ a: 1 })
    route.meta = { b: 2 }
    route.name = 'custom'
    route.addAlias(['/other'])
    new EditableTreeNode(parent).addToMeta({ a: 1 })
    parent.setCustomRouteBlock('[a].vue', { params: { path: { a: 'date' } } })
    route.path = 'users/:b(\\d+)'

    expect(route.params).toMatchObject([
      { paramName: 'renamedA', parser: 'date' },
      { paramName: 'renamedB', re: '\\d+' },
    ])
    expect(node.regexp).toBe('/^\\/([^/]+?)\\/users\\/(\\d+)$/')
    // the file segments keep the original names
    expect(parent.value.subSegments).toMatchObject([{ paramName: 'a' }])

    // params added by a path edit keep their own names
    route.path = ':other'
    expect(route.params).toMatchObject([
      { paramName: 'renamedA' },
      { paramName: 'other' },
    ])
  })

  it('keeps param edits after other edits', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const root = new EditableTreeNode(tree)
    const node = tree.insert('[a]/[b]', '[a]/[b].vue')
    const route = findRoute(root, '/[a]/[b]')
    const [a, b] = route.params

    a!.parser = 'int'
    b!.re = '\\d+'
    route.addToMeta({ x: 1 })
    // older handles see edits done on newer ones
    route.params[0]!.paramName = 'renamed'

    expect(a!.paramName).toBe('renamed')
    expect(route.params).toMatchObject([
      { paramName: 'renamed', parser: 'int' },
      { paramName: 'b', re: '\\d+' },
    ])
    expect(node.regexp).toBe('/^\\/([^/]+?)\\/(\\d+)$/')
  })

  it('validates regexps set on a param', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const root = new EditableTreeNode(tree)
    const route = root.insertRoute(':a/:b/:c(\\d+)', 'a.vue')
    const [a, b, c] = route.params

    a!.re = '(\\d+)'
    expect('VUE_ROUTER_B0023').toHaveBeenWarnedTimes(1)
    b!.re = 'x/y'
    c!.re = null
    route.addToMeta({ x: 1 })

    expect(route.params).toMatchObject([
      { re: null },
      { re: 'x\\/y' },
      { re: null },
    ])
    expect(tree.children.get(':a/:b/:c(\\d+)')!.regexp).toBe(
      '/^\\/([^/]+?)\\/(x\\/y)\\/([^/]+?)$/'
    )
  })

  describe('param name validation', () => {
    it('strips invalid characters when a param is renamed', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)
      root.insertRoute(':id', 'a.vue')
      tree.insert('[id]', 'b.vue')
      const fromPath = findRoute(root, '/:id')
      const fromFile = findRoute(root, '/[id]')
      expect(fromPath.params[0]?.paramName).toBeDefined()
      expect(fromFile.params[0]?.paramName).toBeDefined()

      fromPath.params[0]!.paramName = `a'}-b`
      expect('VUE_ROUTER_B0027').toHaveBeenWarnedTimes(1)
      fromFile.params[0]!.paramName = 'my-id'
      expect('VUE_ROUTER_B0027').toHaveBeenWarnedTimes(2)
      expect(fromPath.params).toMatchObject([{ paramName: 'ab' }])
      expect(fromFile.params).toMatchObject([{ paramName: 'myid' }])
    })

    it('keeps valid names when a param is renamed', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)
      root.insertRoute(':id', 'a.vue')
      const node = findRoute(root, '/:id')

      node.params[0]!.paramName = 'user_Id2'
      expect(node.params).toMatchObject([{ paramName: 'user_Id2' }])
    })

    it('warns when a param is renamed to an empty name', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const root = new EditableTreeNode(tree)
      root.insertRoute(':id', 'a.vue')
      const node = findRoute(root, '/:id')

      node.params[0]!.paramName = ''
      expect(node.params).toMatchObject([{ paramName: '' }])
      expect('VUE_ROUTER_B0028').toHaveBeenWarned()
    })
  })

  it('adds params with custom regex', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id(\\d+)', 'file.vue')
    const node = tree.children.get(':id(\\d+)')!
    expect(node.fullPath).toBe('/:id(\\d+)')
    expect(node.path).toBe('/:id(\\d+)')
    expect(node.params).toMatchObject([
      {
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
    ])
  })

  it('adds a param with empty regex', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id()', 'file.vue')
    const node = tree.children.get(':id()')!
    expect(node.fullPath).toBe('/:id()')
    expect(node.path).toBe('/:id()')
    expect(node.params).toMatchObject([
      {
        paramName: 'id',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: false,
      },
    ])
  })

  it('adds a param with a modifier and custom regex', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id(\\d+)+', 'file.vue')
    const node = tree.children.get(':id(\\d+)+')!
    expect(node.fullPath).toBe('/:id(\\d+)+')
    expect(node.path).toBe('/:id(\\d+)+')
    expect(node.params).toMatchObject([
      {
        paramName: 'id',
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
      },
    ])
  })

  it('adds a param with a modifier and empty regex', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute(':id()+', 'file.vue')
    const node = tree.children.get(':id()+')!
    expect(node.fullPath).toBe('/:id()+')
    expect(node.path).toBe('/:id()+')
    expect(node.params).toMatchObject([
      {
        paramName: 'id',
        modifier: '+',
        optional: false,
        repeatable: true,
        isSplat: false,
      },
    ])
  })

  it('detects a splat', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)

    editable.insertRoute('/:path(.*)', 'file.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get(':path(.*)')!
    expect(child.fullPath).toBe('/:path(.*)')
    expect(child.path).toBe('/:path(.*)')
    expect(child.params).toMatchObject([
      {
        paramName: 'path',
        modifier: '',
        optional: false,
        repeatable: false,
        isSplat: true,
      },
    ])
  })

  it('can override children path with relative ones', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)
    const parent = editable.insertRoute('parent', 'file.vue')
    const child = parent.insertRoute('child', 'file.vue')
    const grandChild = child.insertRoute('grandchild', 'file.vue')

    child.path = 'relative'
    expect(child.path).toBe('relative')
    expect(child.fullPath).toBe('/parent/relative')
    expect(grandChild.fullPath).toBe('/parent/relative/grandchild')

    child.path = '/absolute'
    expect(child.path).toBe('/absolute')
    expect(child.fullPath).toBe('/absolute')
    expect(grandChild.fullPath).toBe('/absolute/grandchild')
  })

  it('can override paths at tho root', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)
    const parent = editable.insertRoute('parent', 'file.vue')
    const child = parent.insertRoute('child', 'child.vue')

    parent.path = '/p'
    expect(parent.path).toBe('/p')
    expect(parent.fullPath).toBe('/p')
    expect(child.fullPath).toBe('/p/child')
  })

  it('still creates valid paths if the path misses a leading slash', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const editable = new EditableTreeNode(tree)
    const parent = editable.insertRoute('parent', 'file.vue')
    const child = parent.insertRoute('child', 'file.vue')

    parent.path = 'bar'
    expect(parent.path).toBe('/bar')
    expect(parent.fullPath).toBe('/bar')
    expect(child.fullPath).toBe('/bar/child')
  })

  describe('special characters (same as raw [x+hh])', () => {
    it('supports hex encoding in path format with single segment', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const editable = new EditableTreeNode(tree)

      const child = editable.insertRoute('.well-known', 'file.vue')
      expect(child).toBeDefined()

      expect(child.fullPath).toBe('/.well-known')
      expect(child.path).toBe('/.well-known')
    })

    it('special character within a param', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const editable = new EditableTreeNode(tree)

      const child = editable.insertRoute(':id.test', 'file.vue')

      expect(child.fullPath).toBe('/:id.test')
      expect(child.params).toMatchObject([
        {
          paramName: 'id',
          modifier: '',
        },
      ])
    })
  })

  describe('overrides stay up to date after reads', () => {
    it('name', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = new EditableTreeNode(tree).insertRoute('foo', 'foo.vue')
      expect(node.name).toBe('/foo')
      node.name = 'custom'
      expect(node.name).toBe('custom')
    })

    it('path and params', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = new EditableTreeNode(tree).insertRoute('foo', 'foo.vue')
      expect(node.path).toBe('/foo')
      expect(node.params).toEqual([])
      node.path = '/bar/:id'
      expect(node.path).toBe('/bar/:id')
      expect(node.params).toMatchObject([{ paramName: 'id' }])
    })

    it('meta with addToMeta and the setter', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = new EditableTreeNode(tree).insertRoute('foo', 'foo.vue')
      expect(node.meta).toEqual({})
      node.addToMeta({ a: 1 })
      expect(node.meta).toEqual({ a: 1 })
      node.addToMeta({ b: 2 })
      expect(node.meta).toEqual({ a: 1, b: 2 })
      node.meta = { c: 3 }
      expect(node.meta).toEqual({ c: 3 })
      node.meta = { d: 4 }
      expect(node.meta).toEqual({ d: 4 })
    })

    it('alias', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = new EditableTreeNode(tree).insertRoute('foo', 'foo.vue')
      expect(node.alias).toBeUndefined()
      node.addAlias(['/a'])
      expect(node.alias).toEqual(['/a'])
      node.alias!.push('/ignored')
      expect(node.alias).toEqual(['/a'])
      node.addAlias(['/b'])
      expect(node.alias).toEqual(['/a', '/b'])
    })

    it('custom route blocks', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('foo', 'foo.vue')
      expect(node.name).toBe('/foo')
      node.setCustomRouteBlock('foo.vue', { name: 'from-block' })
      expect(node.name).toBe('from-block')
      node.setCustomRouteBlock('foo.vue', undefined)
      expect(node.name).toBe('/foo')
    })

    it('parent overrides in the full path', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const child = tree.insert('foo/bar', 'foo/bar.vue')
      expect(child.fullPath).toBe('/foo/bar')
      new EditableTreeNode(child.parent!).path = '/baz'
      expect(child.fullPath).toBe('/baz/bar')
    })
  })
})
