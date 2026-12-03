import { describe, expect, it } from 'vitest'
import { createRouteTree } from './routeTree'
import type { TreeNode } from './tree'
import { compileTreeNodeMatcher } from '../codegen/compilePathMatcher'
import { mockWarn } from '../../tests/vitest-mock-warn'

/** `fullPath -> default component` of every node with components. */
function routes(root: TreeNode) {
  return Object.fromEntries(
    Array.from(root.getChildrenDeep())
      .filter(node => node.hasComponents)
      .map(node => [node.fullPath, node.components])
  )
}

describe('createRouteTree', () => {
  mockWarn()

  it('builds the routes of the files', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    tree.addFile('/app/pages/index.vue')
    tree.addFile('/app/pages/users/[id].vue')
    tree.addFile('/app/pages/docs/[...slug].vue')
    tree.addFile('/app/pages/docs/[[...all]].vue')

    expect(routes(tree.root)).toEqual({
      '/': { default: '/app/pages/index.vue' },
      '/users/:id': { default: '/app/pages/users/[id].vue' },
      '/docs/:slug(.*)': { default: '/app/pages/docs/[...slug].vue' },
      '/docs/:all(.*)?': { default: '/app/pages/docs/[[...all]].vue' },
    })
    const id = tree.files.get('/app/pages/users/[id].vue')!.node
    expect(id.name).toBe('/users/[id]')
    expect(id.path).toBe(':id')
    expect(id.pathParams.map(param => param.paramName)).toEqual(['id'])
  })

  it('ignores files outside of the roots', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    expect(tree.addFile('/app/other/index.vue')).toBeUndefined()
    expect(tree.addFile('/app/pages-other/index.vue')).toBeUndefined()
    expect(tree.files.size).toBe(0)
  })

  it('uses the root path prefix', () => {
    const tree = createRouteTree({
      roots: [{ src: '/app/admin/', path: 'admin/' }],
    })
    tree.addFile('/app/admin/index.vue')
    expect(routes(tree.root)).toEqual({
      '/admin': { default: '/app/admin/index.vue' },
    })
  })

  it('keeps the file of the root with the highest priority', () => {
    const tree = createRouteTree({ roots: ['/app/pages', '/layer/pages'] })
    tree.addFile('/layer/pages/about.vue')
    tree.addFile('/app/pages/about.vue')
    tree.addFile('/layer/pages/about.vue')

    expect(routes(tree.root)).toEqual({
      '/about': { default: '/app/pages/about.vue' },
    })
    expect(tree.files.get('/layer/pages/about.vue')!.active).toBe(false)

    expect(tree.removeFile('/app/pages/about.vue')).toBe(true)
    expect(routes(tree.root)).toEqual({
      '/about': { default: '/layer/pages/about.vue' },
    })
    expect(tree.files.get('/layer/pages/about.vue')!.active).toBe(true)
  })

  it('nests files of different roots', () => {
    const tree = createRouteTree({ roots: ['/app/pages', '/layer/pages'] })
    tree.addFile('/app/pages/users.vue')
    tree.addFile('/layer/pages/users/[id].vue')

    const users = tree.files.get('/app/pages/users.vue')!.node
    expect([...users.children.values()].map(child => child.path)).toEqual([
      ':id',
    ])
  })

  it('records the mode of the files', () => {
    const tree = createRouteTree({
      roots: ['/app/pages'],
      modes: ['client', 'server'],
    })
    const client = tree.addFile('/app/pages/about.client.vue')!
    const server = tree.addFile('/app/pages/about.server.vue')!
    tree.addFile('/app/pages/info@aside.client.vue')

    expect(client).toMatchObject({ routePath: 'about', mode: 'client' })
    expect(client.node).toBe(server.node)
    // different modes do not shadow each other
    expect(
      tree.getNodeFiles(client.node).map(file => [file.mode, file.active])
    ).toEqual([
      ['client', true],
      ['server', true],
    ])
    expect(routes(tree.root)).toEqual({
      '/about': { default: '/app/pages/about.client.vue' },
      '/info': { aside: '/app/pages/info@aside.client.vue' },
    })
  })

  it('keeps unknown modes in the route path', () => {
    const tree = createRouteTree({
      roots: ['/app/pages'],
      modes: ['client'],
      pathParser: { dotNesting: false },
    })
    tree.addFile('/app/pages/about.server.vue')
    expect(routes(tree.root)).toEqual({
      '/about.server': { default: '/app/pages/about.server.vue' },
    })
  })

  it('keeps named views and parents', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    tree.addFile('/app/pages/users.vue')
    tree.addFile('/app/pages/users/index.vue')
    tree.addFile('/app/pages/users/index@aside.vue')

    const users = tree.root.children.get('users')!
    expect(users.components).toEqual({ default: '/app/pages/users.vue' })
    expect(users.children.get('index')!.components).toEqual({
      default: '/app/pages/users/index.vue',
      aside: '/app/pages/users/index@aside.vue',
    })
    expect(tree.files.get('/app/pages/users/index@aside.vue')!.viewName).toBe(
      'aside'
    )
  })

  it('removes the nodes left without files', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    tree.addFile('/app/pages/a/b/c.vue')
    tree.addFile('/app/pages/a.vue')

    tree.removeFile('/app/pages/a/b/c.vue')
    expect(routes(tree.root)).toEqual({ '/a': { default: '/app/pages/a.vue' } })
    expect(tree.root.children.get('a')!.children.size).toBe(0)

    tree.removeFile('/app/pages/a.vue')
    expect(tree.root.children.size).toBe(0)
    expect(tree.removeFile('/app/pages/a.vue')).toBe(false)
  })

  it('updates a file added again', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    tree.addFile('/app/pages/a.vue')
    tree.addFile('/app/pages/a.vue')
    expect(tree.files.size).toBe(1)
    expect(tree.getNodeFiles(tree.root.children.get('a')!)).toHaveLength(1)
  })

  it('clears the tree', () => {
    const tree = createRouteTree({ roots: ['/app/pages'] })
    tree.addFile('/app/pages/a.vue')
    tree.clear()
    expect(tree.files.size).toBe(0)
    expect(tree.root.children.size).toBe(0)
    tree.addFile('/app/pages/b.vue')
    expect(routes(tree.root)).toEqual({ '/b': { default: '/app/pages/b.vue' } })
  })

  it('uses a custom route name', () => {
    const tree = createRouteTree({
      roots: ['/app/pages'],
      getRouteName: node => node.value.rawSegment.toUpperCase(),
    })
    expect(tree.addFile('/app/pages/about.vue')!.node.name).toBe('ABOUT')
  })

  it('compiles the matchers of the nodes with the tree options', () => {
    const tree = createRouteTree({
      roots: ['/app/pages'],
      caseSensitive: true,
    })
    const { node } = tree.addFile('/app/pages/users/[id=int].vue')!
    const matcher = compileTreeNodeMatcher(node)
    expect(matcher.params).toEqual([
      { name: 'id', optional: false, repeatable: false },
    ])
    expect(matcher.imports).toContain('PARAM_PARSER_INT')
    expect(matcher.code).toContain('/^\\/users\\/([^/]+?)$/')
    expect(matcher.score).toEqual(node.score)
  })
})
