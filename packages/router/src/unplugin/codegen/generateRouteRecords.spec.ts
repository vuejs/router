import { basename } from 'pathe'
import { describe, expect, it } from 'vitest'
import type { TreeNode } from '../core/tree'
import { createRootTreeNode } from '../core/tree'
import { resolveOptions } from '../options'
import { generateRouteRecords } from './generateRouteRecords'
import { ImportsMap } from '../core/utils'
import { createMemoryHistory, createRouter } from '../../index'

const DEFAULT_OPTIONS = resolveOptions({})

describe('generateRouteRecord', () => {
  function generateRouteRecordSimple(tree: TreeNode) {
    return generateRouteRecords(
      tree,
      {
        ...DEFAULT_OPTIONS,
        ...tree.options,
      },
      new ImportsMap()
    )
  }

  it('works with an empty tree', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)

    expect(generateRouteRecordSimple(tree)).toMatchInlineSnapshot(`
      "[

      ]"
    `)
  })

  it('skips routes for lone _parent files', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')

    expect(generateRouteRecordSimple(tree)).toMatchInlineSnapshot(`
      "[

      ]"
    `)
  })

  it('keeps routes with _parent when children exist', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('nested/_parent', 'nested/_parent.vue')
    tree.insert('nested/index', 'nested/index.vue')

    expect(generateRouteRecordSimple(tree)).toContain("path: '/nested'")
  })

  it('skips nested lone _parent files', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/index', 'users/index.vue')
    tree.insert('users/settings/_parent', 'users/settings/_parent.vue')

    const routes = generateRouteRecordSimple(tree)

    expect(routes).toContain("path: '/users'")
    expect(routes).not.toContain("path: '/users/settings'")
  })

  it('emits an empty array for multiple lone _parent files', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a/_parent', 'a/_parent.vue')
    tree.insert('b/_parent', 'b/_parent.vue')

    expect(generateRouteRecordSimple(tree)).toMatchInlineSnapshot(`
      "[

      ]"
    `)
  })

  it('can reload sibling routes after removing the last child of a _parent', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a/_parent', 'a/_parent.vue')
    tree.insert('a/index', 'a/index.vue')
    tree.insert('b', 'b.vue')
    tree.remove('a/index')

    const routes = new Function(`return ${generateRouteRecordSimple(tree)}`)()
    const router = createRouter({ history: createMemoryHistory(), routes })

    // HMR iterates the routes with for...of, which visits array holes.
    router.clearRoutes()
    for (const route of routes) router.addRoute(route)

    expect(router.getRoutes().map(route => route.path)).toEqual(['/b'])
    expect(router.resolve('/b').name).toBe('/b')
  })

  it('skips an index with name: false before a matching child', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree
      .insert('users/index', 'users/index.vue')
      .setCustomRouteBlock('users/index.vue', { name: false })
    tree.insert('users/profile', 'users/profile.vue')

    const routes = new Function(`return ${generateRouteRecordSimple(tree)}`)()
    const router = createRouter({ history: createMemoryHistory(), routes })

    expect(router.resolve('/users/profile').name).toBe('/users/profile')
  })

  it('skips records and imports for a subtree with no matchable pages', () => {
    const options = resolveOptions({ importMode: 'sync' })
    const tree = createRootTreeNode(options)
    tree
      .insert('admin/_parent', 'admin/_parent.vue')
      .setDefinePageImport('admin/_parent.vue', true)
    tree.insert('admin/settings/_parent', 'admin/settings/_parent.vue')
    tree.insert('users', 'users.vue')
    tree.insert('users/profile', 'users/profile.vue')

    const importsMap = new ImportsMap()
    const routes = generateRouteRecords(tree, options, importsMap)

    expect(routes).not.toContain('admin')
    expect(importsMap.toString()).toMatchInlineSnapshot(`
      "import _page_0 from 'users.vue'
      import _page_1 from 'users/profile.vue'
      "
    `)
  })

  it('keeps a matchable parent when all its children are skipped', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('admin', 'admin.vue')
    tree.insert('admin/settings/_parent', 'admin/settings/_parent.vue')

    const code = generateRouteRecordSimple(tree)
    expect(code).toContain('/* no children */')

    const routes = new Function(`return ${code}`)()
    const router = createRouter({ history: createMemoryHistory(), routes })
    expect(router.resolve('/admin').name).toBe('/admin')
  })

  // regression test for https://github.com/vuejs/router/issues/2641
  // when beforeWriteFiles removes the only child of a wrapper node, the
  // wrapper must disappear too instead of emitting an empty route record
  it('drops the wrapper when its last child is deleted', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('home/user', 'home/user.vue')
    const leaf = tree.insert('home/component/foo', 'home/component/foo.vue')
    leaf.delete()

    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  // https://github.com/vuejs/router/issues/3018
  it.each([
    ['(app)/_parent.vue', '(landing)/_parent.vue'],
    ['(app).vue', '(landing).vue'],
  ])(
    'matches the group index page before a sibling group layout (%s, %s)',
    (appLayout, landingLayout) => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      for (const file of [
        appLayout,
        '(app)/home.vue',
        landingLayout,
        '(landing)/index.vue',
      ]) {
        tree.insert(file.slice(0, -4), file)
      }
      const routes = new Function(`return ${generateRouteRecordSimple(tree)}`)()
      const router = createRouter({ history: createMemoryHistory(), routes })

      expect(router.resolve('/').name).toBe('/(landing)/')
      expect(router.resolve('/home').name).toBe('/(app)/home')
    }
  )

  it('does not sort a group first for an index page with name: false', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('(a)', '(a).vue')
    tree.insert('(a)/home', '(a)/home.vue')
    tree.insert('(z)', '(z).vue')
    tree
      .insert('(z)/index', '(z)/index.vue')
      .setCustomRouteBlock('(z)/index.vue', { name: false })
    const routes = new Function(`return ${generateRouteRecordSimple(tree)}`)()
    const router = createRouter({ history: createMemoryHistory(), routes })

    expect(router.resolve('/').name).toBe('/(a)')
  })

  it('works with some paths at root', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a', 'a.vue')
    tree.insert('b', 'b.vue')
    tree.insert('c', 'c.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('handles multiple named views', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('foo@a', 'foo@a.vue')
    tree.insert('foo@b', 'foo@b.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('handles single named views', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('foo@a', 'foo@a.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('generates valid definePage imports for any named view name', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('foo@side-bar', 'foo@side-bar.vue')
    const node = tree.insert('foo@nav.top', 'foo@nav.top.vue')
    node.setDefinePageImport('foo@side-bar.vue', true)
    node.setDefinePageImport('foo@nav.top.vue', true)

    const importsMap = new ImportsMap()
    const routes = generateRouteRecords(tree, DEFAULT_OPTIONS, importsMap)

    expect(importsMap.toString()).toMatchInlineSnapshot(`
      "import _definePage_side_2d_bar_0 from 'foo@side-bar.vue?definePage&vue&lang.tsx'
      import _definePage_nav_2e_top_1 from 'foo@nav.top.vue?definePage&vue&lang.tsx'
      import { _mergeRouteRecord } from 'vue-router/experimental'
      "
    `)
    expect(routes).toContain('_definePage_side_2d_bar_0,\n')
    expect(routes).toContain('_definePage_nav_2e_top_1\n')
  })

  it.each(['webpack', 'rspack'] as const)(
    'keeps definePage imports away from vue-loader with %s',
    framework => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('foo', 'foo.vue').setDefinePageImport('foo.vue', true)
      tree.insert('bar', 'bar.tsx').setDefinePageImport('bar.tsx', true)

      const importsMap = new ImportsMap()
      generateRouteRecords(
        tree,
        { ...DEFAULT_OPTIONS, _framework: framework },
        importsMap
      )

      expect(importsMap.toString()).toMatchInlineSnapshot(`
        "import _definePage_default_0 from 'bar.tsx?definePage&lang.tsx'
        import { _mergeRouteRecord } from 'vue-router/experimental'
        import _definePage_default_2 from 'foo.vue.definePage.tsx?definePage!=!foo.vue?definePage&vue&lang.tsx'
        "
      `)
    }
  )

  it('nested children', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a/a', 'a/a.vue')
    tree.insert('a/b', 'a/b.vue')
    tree.insert('a/c', 'a/c.vue')
    tree.insert('b/b', 'b/b.vue')
    tree.insert('b/c', 'b/c.vue')
    tree.insert('b/d', 'b/d.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    tree.insert('c', 'c.vue')
    tree.insert('d', 'd.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('adds children and name when folder and component exist', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('a/c', 'a/c.vue')
    tree.insert('b/c', 'b/c.vue')
    tree.insert('a', 'a.vue')
    tree.insert('d', 'd.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('correctly names index files', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('index', 'index.vue')
    tree.insert('b/index', 'b/index.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('handles non nested routes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users', 'users.vue')
    tree.insert('users/index', 'users/index.vue')
    tree.insert('users/other', 'users/other.vue')
    tree.insert('users.not-nested', 'users.not-nested.vue')
    tree.insert('users/[id]/index', 'users/[id]/index.vue')
    tree.insert('users/[id]/other', 'users/[id]/other.vue')
    tree.insert('users/[id]', 'users/[id].vue')
    tree.insert('users/[id].not-nested', 'users/[id].not-nested.vue')
    tree.insert('users.[id].also-not-nested', 'users.[id].also-not-nested.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('removes trailing slashes', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('users/index', 'users/index.vue')
    tree.insert('users/other', 'users/other.vue')
    tree.insert('nested', 'nested.vue')
    tree.insert('nested/index', 'nested/index.vue')
    tree.insert('nested/other', 'nested/other.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('encodes special characters in path segments', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('my page', 'my page.vue')
    tree.insert('users/hello world', 'users/hello world.vue')
    tree.insert('café', 'café.vue')
    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('does not encode RFC 3986 valid path characters', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)

    // @ character (common in profile/user routes)
    tree.insert('@profile', '@profile.vue')
    tree.insert('user@domain', 'user@domain.vue')

    // Other valid sub-delimiters
    tree.insert('hello!', 'hello!.vue')
    tree.insert("it's-fine", "it's-fine.vue")
    tree.insert('item(1)', 'item(1).vue')
    tree.insert('foo*bar', 'foo*bar.vue')

    expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
  })

  it('generate static imports', () => {
    const options = resolveOptions({
      ...DEFAULT_OPTIONS,
      importMode: 'sync',
    })
    const tree = createRootTreeNode(options)
    tree.insert('a', 'a.vue')
    tree.insert('b', 'b.vue')
    tree.insert('nested/file/c', 'nested/file/c.vue')
    const importList = new ImportsMap()
    expect(generateRouteRecords(tree, options, importList)).toMatchSnapshot()

    expect(importList.toString()).toMatchSnapshot()
  })

  it('generate custom imports', () => {
    const options = resolveOptions({
      importMode: filepath =>
        basename(filepath) === 'a.vue' ? 'sync' : 'async',
    })

    const tree = createRootTreeNode(options)
    tree.insert('a', 'a.vue')
    tree.insert('b', 'b.vue')
    tree.insert('nested/file/c', 'nested/file/c.vue')
    const importList = new ImportsMap()
    expect(generateRouteRecords(tree, options, importList)).toMatchSnapshot()

    expect(importList.toString()).toMatchSnapshot()
  })

  describe('names', () => {
    it('creates single word names', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('index', 'index.vue')
      tree.insert('about', 'about.vue')
      tree.insert('users/index', 'users/index.vue')
      tree.insert('users/[id]', 'users/[id].vue')
      tree.insert('users/[id]/edit', 'users/[id]/edit.vue')
      tree.insert('users/new', 'users/new.vue')

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('creates multi word names', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('index', 'index.vue')
      tree.insert('my-users', 'my-users.vue')
      tree.insert('MyPascalCaseUsers', 'MyPascalCaseUsers.vue')
      tree.insert(
        'some-nested/file-with-[id]-in-the-middle',
        'some-nested/file-with-[id]-in-the-middle.vue'
      )

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('works with nested views', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('index', 'index.vue')
      tree.insert('users', 'users.vue')
      tree.insert('users/index', 'users/index.vue')
      tree.insert('users/[id]/edit', 'users/[id]/edit.vue')
      tree.insert('users/[id]', 'users/[id].vue')

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('handles empty names', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('about', 'about.vue')
      node.setCustomRouteBlock('about', {
        name: '',
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })
  })

  describe('route block', () => {
    it('adds meta data', async () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      node.setCustomRouteBlock('index', {
        meta: {
          auth: true,
          title: 'Home',
        },
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('merges multiple meta properties', async () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      node.setCustomRouteBlock('index', {
        path: '/custom',
        meta: {
          one: true,
        },
      })
      node.setCustomRouteBlock('index@named', {
        name: 'hello',
        meta: {
          two: true,
        },
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('merges regardless of order', async () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      node.setCustomRouteBlock('index', {
        name: 'a',
      })
      node.setCustomRouteBlock('index@named', {
        name: 'b',
      })

      const one = generateRouteRecordSimple(tree)

      node.setCustomRouteBlock('index@named', {
        name: 'b',
      })
      node.setCustomRouteBlock('index', {
        name: 'a',
      })

      expect(generateRouteRecordSimple(tree)).toBe(one)

      expect(one).toMatchSnapshot()
    })

    it('handles named views with empty route blocks', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      const n2 = tree.insert('index@named', 'index@named.vue')
      expect(node).toBe(n2)
      // coming from index
      node.setCustomRouteBlock('index', {
        meta: {
          auth: true,
          title: 'Home',
        },
      })
      // coming from index@named (no route block)
      node.setCustomRouteBlock('index@named', undefined)

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('merges alias properties', async () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      node.setCustomRouteBlock('index', {
        alias: ['/one'],
      })
      node.setCustomRouteBlock('index@named', {
        alias: ['/two', '/three'],
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('handles a single static alias', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users', {
        alias: ['/people'],
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('handles multiple aliases', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('users', 'users.vue')
      node.setCustomRouteBlock('users', {
        alias: ['/people', '/members'],
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('handles dynamic alias path', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('users/[id]', 'users/[id].vue')
      node.setCustomRouteBlock('users/[id]', {
        alias: ['/people/:id'],
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('merges deep meta properties', async () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      const node = tree.insert('index', 'index.vue')
      node.setCustomRouteBlock('index', {
        meta: {
          a: { one: 1 },
          b: { a: [2] },
        },
      })
      node.setCustomRouteBlock('index@named', {
        meta: {
          a: { two: 1 },
          b: { a: [3] },
        },
      })

      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })
  })

  it('preserves backslashes in path overrides', () => {
    const tree = createRootTreeNode(DEFAULT_OPTIONS)
    tree.insert('test/[id]', 'test/[id].vue')
    const node = tree.insert('test/[id]/index', 'test/[id]/index.vue')
    node.setCustomRouteBlock('test/[id]/index', {
      path: '/:id(\\d+)',
    })

    const result = generateRouteRecordSimple(tree)
    expect(result).toContain("path: '/:id(\\\\d+)'")
  })

  describe('raw paths insertions', () => {
    it('works with raw paths', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insertParsedPath('a', 'a.vue')
      tree.insertParsedPath('b', 'b.vue')
      tree.insertParsedPath('c', 'c.vue')
      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('works with mixed nodes', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insertParsedPath('a', 'a.vue')
      tree.insert('b', 'b.vue')
      tree.insertParsedPath('c', 'c.vue')
      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('works with nested nodes', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insertParsedPath('a/b/c', 'a.vue')
      tree.insertParsedPath('a/b/d', 'a.vue')
      tree.insertParsedPath('a/d/c', 'a.vue')
      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('do not nest raw segments with file based', () => {
      const tree = createRootTreeNode(DEFAULT_OPTIONS)
      tree.insert('a/b', 'a/b.vue')
      // should be separated
      tree.insertParsedPath('a/b/c', 'a.vue')
      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })

    it('dedupes sync imports for the same component', () => {
      const tree = createRootTreeNode(
        resolveOptions({
          importMode: 'sync',
        })
      )

      tree.insertParsedPath('a/b', 'a.vue')
      tree.insertParsedPath('a/c', 'a.vue')

      // what matters is that the import name is reused _page_0
      expect(generateRouteRecordSimple(tree)).toMatchSnapshot()
    })
  })
})
