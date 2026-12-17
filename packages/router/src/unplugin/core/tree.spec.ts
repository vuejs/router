import { describe, expect, it } from 'vitest'
import type { Options } from '../options'
import { DEFAULT_OPTIONS, resolveOptions } from '../options'
import type { TreeNodeValueMatcherPart } from './tree'
import {
  collectReplacedFiles,
  createRootTreeNode,
  createRouteTree,
  RouteTree,
} from './tree'
import { TreeNodeType, type TreePathParam } from './treeNodeValue'
import { resolve } from 'pathe'
import { mockWarn } from '../../tests/vitest-mock-warn'
import { getPascalCaseRouteName } from './utils'
import { EditableTreeNode } from './extendRoutes'

describe('Tree', () => {
  const RESOLVED_OPTIONS = resolveOptions({
    ...DEFAULT_OPTIONS,
    caseSensitive: true,
  })
  mockWarn()

  it('creates an empty tree', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    expect(tree.children.size).toBe(0)
  })

  it('creates a tree with a single static path', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('foo', 'foo.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get('foo')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: 'foo',
      fullPath: '/foo',
      _type: TreeNodeType.static,
    })
    expect(child.children.size).toBe(0)
  })

  it('creates a tree with a single param', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id]', '[id].vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get('[id]')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[id]',
      params: [{ paramName: 'id' }],
      fullPath: '/:id',
      _type: TreeNodeType.param,
    })
    expect(child.children.size).toBe(0)
  })

  it('does not make a splat from a dot inside a param name', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('[a.b]', '[a.b].vue')
    expect(node.fullPath).toBe('/:ab')
    expect(node.pathParams).toMatchObject([{ paramName: 'ab', isSplat: false }])
    expect('VUE_ROUTER_B0027').toHaveBeenWarned()
  })

  it('escapes a colon of a static file segment in the path', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('a:b', 'a:b.vue')
    expect(node.fullPath).toBe('/a\\:b')
    expect(node.pathParams).toEqual([])
    expect(node.regexp).toBe('/^\\/a:b$/')
  })

  it('parses a custom param type', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id=int]', '[id=int].vue')
    const child = tree.children.get('[id=int]')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[id=int]',
      params: [
        {
          type: 'path',
          paramName: 'id',
          parser: 'int',
        },
      ],
      fullPath: '/:id',
      _type: TreeNodeType.param,
    })
  })

  it('parses a repeatable custom param type', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id=int]+', '[id=int]+.vue')
    const child = tree.children.get('[id=int]+')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[id=int]+',
      params: [
        {
          type: 'path',
          paramName: 'id',
          parser: 'int',
          repeatable: true,
          modifier: '+',
        },
      ],
      fullPath: '/:id+',
      _type: TreeNodeType.param,
    })
  })

  it('parses an optional custom param type', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[[id=int]]', '[[id=int]].vue')
    const child = tree.children.get('[[id=int]]')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[[id=int]]',
      params: [
        {
          type: 'path',
          paramName: 'id',
          parser: 'int',
          optional: true,
          modifier: '?',
        },
      ],
      fullPath: '/:id?',
      _type: TreeNodeType.param,
    })
  })

  it('parses a repeatable optional custom param type', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[[id=int]]+', '[[id=int]]+.vue')
    const child = tree.children.get('[[id=int]]+')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[[id=int]]+',
      params: [
        {
          type: 'path',
          paramName: 'id',
          parser: 'int',
          repeatable: true,
          optional: true,
          modifier: '*',
        },
      ],
      fullPath: '/:id*',
      _type: TreeNodeType.param,
    })
  })

  it('parses a custom param type with sub segments', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('a-[id=int]-b', 'file.vue')
    const child = tree.children.get('a-[id=int]-b')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: 'a-[id=int]-b',
      params: [
        {
          type: 'path',
          paramName: 'id',
          parser: 'int',
        },
      ],
      fullPath: '/a-:id-b',
      _type: TreeNodeType.param,
    })
  })

  describe('special character encoding [x+hh]', () => {
    it('parses single hex character code', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const child = tree.insert('[x+2E]well-known', '[x+2E]well-known.vue')
      expect(child).toBeDefined()

      expect(child.value).toMatchObject({
        rawSegment: '[x+2E]well-known',
        pathSegment: '.well-known',
      })
      expect(child.fullPath).toBe('/.well-known')
      expect(child.value.params).toEqual([])
      expect(child.value.isStatic()).toBe(true)
    })

    it('parses multiple hex character codes in separate brackets', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const child = tree.insert('[x+2E][x+2F]test', '[x+2E][x+2F]test.vue')

      expect(child.value).toMatchObject({
        rawSegment: '[x+2E][x+2F]test',
        pathSegment: './test',
      })
      expect(child.fullPath).toBe('/./test')
      expect(child.value.isStatic()).toBe(true)
    })

    it('parses hex codes mixed with static prefix', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const child = tree.insert('prefix-[x+2E]-suffix', 'file.vue')

      expect(child.value).toMatchObject({
        rawSegment: 'prefix-[x+2E]-suffix',
        pathSegment: 'prefix-.-suffix',
      })
      expect(child.fullPath).toBe('/prefix-.-suffix')
      expect(child.value.isStatic()).toBe(true)
    })

    it('creates smiley route path', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const smileyNode = tree.insert(
        'smileys/[x+3A]-[x+29]',
        'smileys/[x+3A]-[x+29].vue'
      )

      expect(smileyNode.value).toMatchObject({
        pathSegment: ':-)',
      })
      expect(smileyNode.fullPath).toBe('/smileys/:-)')
      expect(smileyNode.value.isStatic()).toBe(true)
    })

    it('allows lowercase hex codes', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('[x+2e]test', '[x+2e]test.vue')
      const child = tree.children.get('[x+2e]test')!

      expect(child.value.pathSegment).toBe('.test')
    })

    it('allows mixed case hex codes', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const child = tree.insert('[x+2F][x+2e]', 'file.vue')
      expect(child.value.pathSegment).toBe('/.')
    })

    it('throws on invalid hex code (non-hex characters)', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+ZZ]', '[x+ZZ].vue')).toThrow(
        /Invalid hex code "ZZ"/
      )
    })

    it('throws on incomplete hex code (single digit)', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+2]', '[x+2].vue')).toThrow(
        /must be exactly 2 digits/
      )
    })

    it('throws when only the second digit is not hex', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+1g]', '[x+1g].vue')).toThrow(
        /Invalid hex code "1g"/
      )
    })

    it('throws on too many digits in hex code', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+2EE]', '[x+2EE].vue')).toThrow(
        /code must be exactly 2 digits/
      )
    })

    it('throws on empty hex code', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+]', '[x+].vue')).toThrow(
        /must be exactly 2 digits/
      )
    })

    it('throws on unclosed hex code bracket', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('[x+2E', '[x+2E.vue')).toThrow(/Invalid segment/)
    })

    it('does not interfere with regular params', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('[id]-[x+2E]-[name]', '[id]-[x+2E]-[name].vue')
      const child = tree.children.get('[id]-[x+2E]-[name]')!

      expect(child.value.isParam()).toBe(true)
      expect(child.value.params).toHaveLength(2)
      expect(child.value.params[0]).toMatchObject({ paramName: 'id' })
      expect(child.value.params[1]).toMatchObject({ paramName: 'name' })
      expect(child.value.pathSegment).toContain('-.-')
      expect(child.value.pathSegment).toContain(':id')
      expect(child.value.pathSegment).toContain(':name')
    })

    it('does not treat param starting with x as hex code', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('[xid]', '[xid].vue')
      const child = tree.children.get('[xid]')!

      expect(child.value.isParam()).toBe(true)
      expect(child.value.params[0]).toMatchObject({ paramName: 'xid' })
      expect(child.value.pathSegment).toBe(':xid')
    })

    it('treats param named exactly x as normal param', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('[x]', '[x].vue')
      const child = tree.children.get('[x]')!

      expect(child.value.isParam()).toBe(true)
      expect(child.value.params[0]).toMatchObject({ paramName: 'x' })
      expect(child.value.pathSegment).toBe(':x')
    })
  })

  it('separate param names from static segments', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id]_a', '[id]_a.vue')
    tree.insert('[a]e[b]f', '[a]e[b]f.vue')
    expect(tree.children.get('[id]_a')!.value).toMatchObject({
      rawSegment: '[id]_a',
      params: [{ paramName: 'id' }],
      fullPath: '/:id()_a',
      _type: TreeNodeType.param,
    })

    expect(tree.children.get('[a]e[b]f')!.value).toMatchObject({
      rawSegment: '[a]e[b]f',
      params: [{ paramName: 'a' }, { paramName: 'b' }],
      fullPath: '/:a()e:b()f',
      _type: TreeNodeType.param,
    })
  })

  it('creates params in nested files', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const nestedId = tree.insert('nested/[id]', 'nested/[id].vue')

    expect(nestedId.value.isParam()).toBe(true)
    expect(nestedId.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'id',
        repeatable: false,
      }),
    ])

    const nestedAId = tree.insert('nested/a/[id]', 'nested/a/[id].vue')
    expect(nestedAId.value.isParam()).toBe(true)
    expect(nestedAId.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'id',
        repeatable: false,
      }),
    ])
  })

  it('creates params in nested folders', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)

    let node = tree.insert('nested/[id]/index', 'nested/[id]/index.vue')
    const id = tree.children.get('nested')!.children.get('[id]')!
    expect(id.value.isParam()).toBe(true)
    expect(id.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'id',
        repeatable: false,
      }),
    ])

    expect(node.value.isParam()).toBe(false)
    expect(node.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'id',
        repeatable: false,
      }),
    ])

    node = tree.insert('nested/[a]/other', 'nested/[a]/other.vue')
    expect(node.value.isParam()).toBe(false)
    expect(node.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'a',
        repeatable: false,
      }),
    ])

    node = tree.insert('nested/a/[id]/index', 'nested/a/[id]/index.vue')
    expect(node.value.isParam()).toBe(false)
    expect(node.params).toEqual([
      expect.objectContaining({
        isSplat: false,
        modifier: '',
        optional: false,
        type: 'path',
        paramName: 'id',
        repeatable: false,
      }),
    ])
  })

  it('handles repeatable params one or more', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id]+', '[id]+.vue')
    expect(tree.children.get('[id]+')!.value).toMatchObject({
      rawSegment: '[id]+',
      params: [
        {
          type: 'path',
          paramName: 'id',
          repeatable: true,
          optional: false,
          modifier: '+',
        },
      ],
      fullPath: '/:id+',
      _type: TreeNodeType.param,
    })
  })

  it('handles repeatable params zero or more', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[[id]]+', '[[id]]+.vue')
    expect(tree.children.get('[[id]]+')!.value).toMatchObject({
      rawSegment: '[[id]]+',
      params: [
        {
          type: 'path',
          paramName: 'id',
          repeatable: true,
          optional: true,
          modifier: '*',
        },
      ],
      fullPath: '/:id*',
      _type: TreeNodeType.param,
    })
  })

  it('handles optional params', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[[id]]', '[[id]].vue')
    expect(tree.children.get('[[id]]')!.value).toMatchObject({
      rawSegment: '[[id]]',
      params: [
        {
          type: 'path',
          paramName: 'id',
          repeatable: false,
          optional: true,
          modifier: '?',
        },
      ],
      fullPath: '/:id?',
      _type: TreeNodeType.param,
    })
  })

  it('handles named views', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('index', 'index.vue')
    tree.insert('index@a', 'index@a.vue')
    tree.insert('index@b', 'index@b.vue')
    tree.insert('nested/foo@a', 'nested/foo@a.vue')
    tree.insert('nested/foo@b', 'nested/foo@b.vue')
    tree.insert('nested/[id]@a', 'nested/[id]@a.vue')
    tree.insert('nested/[id]@b', 'nested/[id]@b.vue')
    tree.insert('not.nested.path@a', 'not.nested.path@a.vue')
    tree.insert('not.nested.path@b', 'not.nested.path@b.vue')
    tree.insert('deep/not.nested.path@a', 'deep/not.nested.path@a.vue')
    tree.insert('deep/not.nested.path@b', 'deep/not.nested.path@b.vue')
    expect([...tree.children.get('index')!.value.components.keys()]).toEqual([
      'default',
      'a',
      'b',
    ])
    expect([
      ...tree.children
        .get('nested')!
        .children.get('foo')!
        .value.components.keys(),
    ]).toEqual(['a', 'b'])
    expect([
      ...tree.children
        .get('nested')!
        .children.get('[id]')!
        .value.components.keys(),
    ]).toEqual(['a', 'b'])
    expect([
      ...tree.children.get('not.nested.path')!.value.components.keys(),
    ]).toEqual(['a', 'b'])
    expect([
      ...tree.children
        .get('deep')!
        .children.get('not.nested.path')!
        .value.components.keys(),
    ]).toEqual(['a', 'b'])
  })

  it('handles single named views that are not default', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('index@a', 'index@a.vue')
    expect([...tree.children.get('index')!.value.components.keys()]).toEqual([
      'a',
    ])
  })

  it('removes the node after all named views', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('index', 'index.vue')
    tree.insert('index@a', 'index@a.vue')
    expect(tree.children.get('index')).toBeDefined()
    tree.remove('index@a')
    expect(tree.children.get('index')).toBeDefined()
    tree.remove('index')
    expect(tree.children.get('index')).toBeUndefined()
  })

  it('clears the overrides and definePage import of a removed named view', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const node = tree.insert('index', 'index.vue')
    tree.insert('index@sidebar', 'index@sidebar.vue')
    node.setCustomRouteBlock('index@sidebar.vue', { alias: ['/panel'] })
    node.setDefinePageImport('index@sidebar.vue', true)

    tree.remove('index@sidebar')

    expect(node.components).toEqual({ default: 'index.vue' })
    expect(node.alias).toEqual([])
    expect(node.needsDefinePageImport).toBe(false)
  })

  it('keeps file overrides and definePage until the last view using the file is removed', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const filePath = '/project/pages/users.vue'
    const node = tree.insert('users', filePath)
    tree.insert('users@aside', filePath)
    tree.insert('users/index', 'users/index.vue')
    node.setCustomRouteBlock(filePath, {
      name: 'members',
      path: '/members',
      props: true,
      meta: { requiresAuth: true },
    })
    node.setDefinePageImport(filePath, true)

    tree.remove('users@aside')

    expect(node.components).toEqual({ default: filePath })
    expect(node.name).toBe('members')
    expect(node.path).toBe('/members')
    expect(node.props).toEqual({ default: true })
    expect(node.meta).toEqual({ requiresAuth: true })
    expect(node.needsDefinePageImport).toBe(true)

    tree.remove('users')

    expect(node.components).toEqual({})
    expect(node.value.overrides).toEqual({})
    expect(node.needsDefinePageImport).toBe(false)
  })

  it('can remove itself from the tree', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree
      .insert('index', 'index.vue')
      .insert('nested', resolve('index/nested.vue'))
    tree.insert('a', 'a.vue').insert('nested', resolve('a/nested.vue'))
    tree.insert('b', 'b.vue')
    expect(tree.children.size).toBe(3)
    tree.children.get('a')!.delete()
    expect(tree.children.size).toBe(2)
    tree.children.get('index')!.delete()
    expect(tree.children.size).toBe(1)
  })

  it('removes parent when deleting last child of a non-matchable node', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const abc = tree.insert('a/b/c', 'a/b/c.vue')
    expect(tree.children.has('a')).toBe(true)
    abc.delete()
    expect(tree.children.has('a')).toBe(false)
  })

  it('handles multiple params', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[a]-[b]', '[a]-[b].vue')
    tree.insert('o[a]-[b]c', 'o[a]-[b]c.vue')
    tree.insert('o[a][b]c', 'o[a][b]c.vue')
    tree.insert('nested/o[a][b]c', 'nested/o[a][b]c.vue')
    expect(tree.children.size).toBe(4)
    expect(tree.children.get('[a]-[b]')!.value).toMatchObject({
      pathSegment: ':a-:b',
    })
  })

  it('creates a tree of nested routes', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('index', 'index.vue')
    tree.insert('a/index', 'a/index.vue')
    tree.insert('a/b/index', 'a/b/index.vue')
    expect(Array.from(tree.children.keys())).toEqual(['index', 'a'])
    const index = tree.children.get('index')!
    expect(index.value).toMatchObject({
      rawSegment: 'index',
      // the root should have a '/' instead of '' for the autocompletion
      fullPath: '/',
    })
    expect(index).toBeDefined()
    const a = tree.children.get('a')!
    expect(a).toBeDefined()
    expect(a.value.components.get('default')).toBeUndefined()
    expect(a.value).toMatchObject({
      rawSegment: 'a',
      fullPath: '/a',
    })
    expect(Array.from(a.children.keys())).toEqual(['index', 'b'])
    const aIndex = a.children.get('index')!
    expect(aIndex).toBeDefined()
    expect(Array.from(aIndex.children.keys())).toEqual([])
    expect(aIndex.value).toMatchObject({
      rawSegment: 'index',
      fullPath: '/a',
    })

    tree.insert('a', 'a.vue')
    expect(a.value.components.get('default')).toBe('a.vue')
    expect(a.value).toMatchObject({
      rawSegment: 'a',
      fullPath: '/a',
    })
  })

  it('handles a modifier for single params', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[id]+', '[id]+.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get('[id]+')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[id]+',
      params: [{ paramName: 'id', modifier: '+' }],
      fullPath: '/:id+',
      pathSegment: ':id+',
      _type: TreeNodeType.param,
    })
    expect(child.children.size).toBe(0)
  })

  it('removes nodes', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('foo', 'foo.vue')
    tree.insert('[id]', '[id].vue')
    tree.remove('foo')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get('[id]')!
    expect(child).toBeDefined()
    expect(child.value).toMatchObject({
      rawSegment: '[id]',
      params: [{ paramName: 'id' }],
      fullPath: '/:id',
      pathSegment: ':id',
    })
    expect(child.children.size).toBe(0)
  })

  it('removes empty folders', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('a/b/c/d', 'a/b/c/d.vue')
    expect(tree.children.size).toBe(1)
    tree.remove('a/b/c/d')
    expect(tree.children.size).toBe(0)
  })

  it('insert returns the node', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const a = tree.insert('a', 'a.vue')
    expect(tree.children.get('a')).toBe(a)
    const bC = tree.insert('b/c', 'b/c.vue')
    expect(tree.children.get('b')!.children.get('c')).toBe(bC)
    const bCD = tree.insert('b/c/d', 'b/c/d.vue')
    expect(tree.children.get('b')!.children.get('c')!.children.get('d')).toBe(
      bCD
    )
  })

  it('keeps parent with file but no children', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('a/b/c/d', 'a/b/c/d.vue')
    tree.insert('a/b', 'a/b.vue')
    expect(tree.children.size).toBe(1)
    const child = tree.children.get('a')!.children.get('b')!
    expect(child).toBeDefined()
    expect(child.children.size).toBe(1)

    tree.remove('a/b/c/d')
    expect(tree.children.size).toBe(1)
    expect(tree.children.get('a')!.children.size).toBe(1)
    expect(child.children.size).toBe(0)
  })

  it('allows a custom name', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    let node = tree.insert('[a]-[b]', '[a]-[b].vue')
    node.value.setOverride('', {
      name: 'custom',
    })
    expect(node.name).toBe('custom')
    expect(node.isNamed()).toBe(true)

    node = tree.insert('auth/login', 'auth/login.vue')
    node.value.setOverride('', {
      name: 'custom-child',
    })
    expect(node.name).toBe('custom-child')
    expect(node.isNamed()).toBe(true)
  })

  it('allows empty name to remove route from route map', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    let node = tree.insert('some-route', 'some-route.vue')

    // Before setting empty name, it should use the default name
    expect(node.name).toBe('/some-route')
    expect(node.isNamed()).toBe(true)

    // Set empty name
    node.value.setOverride('', {
      name: '',
    })
    expect(node.name).toBe('')
    expect(node.isNamed()).toBe(false)

    // Set false name
    node.value.setOverride('', {
      name: false,
    })
    expect(node.name).toBe(false)
    expect(node.isNamed()).toBe(false)

    // Test with nested route
    node = tree.insert('nested/child', 'nested/child.vue')
    expect(node.name).toBe('/nested/child')
    expect(node.isNamed()).toBe(true)

    node.value.setOverride('', {
      name: '',
    })
    expect(node.name).toBe('')
    expect(node.isNamed()).toBe(false)

    node.value.setOverride('', {
      name: false,
    })
    expect(node.name).toBe(false)
    expect(node.isNamed()).toBe(false)
  })

  it('allows a custom path', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    let node = tree.insert('[a]-[b]', '[a]-[b].vue')
    node.value.setOverride('', {
      path: '/custom',
    })
    expect(node.path).toBe('/custom')
    expect(node.fullPath).toBe('/custom')

    node = tree.insert('auth/login', 'auth/login.vue')
    node.value.setOverride('', {
      path: '/custom-child',
    })
    expect(node.path).toBe('/custom-child')
    expect(node.fullPath).toBe('/custom-child')
  })

  // https://github.com/posva/unplugin-vue-router/pull/597
  // added because in Nuxt the result was different
  it('does not contain duplicated params when a child route overrides the path', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('[a]', '[a].vue')
    const node = tree.insert('[a]/b', '[a]/b.vue')
    node.value.setOverride('', {
      path: '/:a()/new-b',
    })
    expect(node.params).toHaveLength(1)
    expect(node.params[0]).toMatchObject({
      type: 'path',
      paramName: 'a',
      isSplat: false,
      modifier: '',
      optional: false,
      repeatable: false,
    } satisfies Partial<TreePathParam>)
  })

  describe('path override and params extraction', () => {
    it('does not add parent params to the cached params of a node', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const parent = tree.insert('[a]', '[a].vue')
      parent.setCustomRouteBlock('[a].vue', { params: { path: { a: 'int' } } })
      const child = tree.insert('[a]/[b]', '[a]/[b].vue')
      child.setCustomRouteBlock('[a]/[b].vue', { path: ':b' })

      expect(child.pathParams.map(p => p.paramName)).toEqual(['a', 'b'])
      // a second read must not add the parent params again
      expect(child.pathParams.map(p => p.paramName)).toEqual(['a', 'b'])
      expect(child.value.pathParams.map(p => p.paramName)).toEqual(['b'])
    })

    it('extracts params from a custom path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users/profile', 'users/profile.vue')

      node.setCustomRouteBlock('users/profile.vue', {
        path: '/users/:id',
      })

      expect(node.pathParams.map(param => param.paramName)).toEqual(['id'])
      expect(node.params.map(param => param.paramName)).toEqual(['id'])
    })

    it('extracts multiple params from a single override segment', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users/profile', 'users/profile.vue')

      node.setCustomRouteBlock('users/profile.vue', {
        path: '/users/:id-:slug',
      })

      expect(node.pathParams.map(param => param.paramName)).toEqual([
        'id',
        'slug',
      ])
    })

    it('has no params when the override path removes them', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id]', '[id].vue')

      node.setCustomRouteBlock('[id].vue', {
        path: '/static',
      })

      expect(node.pathParams).toEqual([])
    })

    // NOTE: redeclaring a parent param in a relative override is invalid: it
    // currently yields the param twice (a duplicated key in the generated
    // types) instead of warning and keeping one. Might not be worth
    // implementing, the case is unlikely to happen
    it.todo('warns and keeps one param when a relative override redeclares a parent param', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('[a]', '[a].vue')
      const node = tree.insert('[a]/b', '[a]/b.vue')
      node.setCustomRouteBlock('[a]/b.vue', { path: ':a' })

      expect(node.pathParams.map(param => param.paramName)).toEqual(['a'])
      expect(`param "a" is declared twice`).toHaveBeenWarned()
    })

    it('keeps parent params on a static relative override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      const node = tree.insert('org/[orgId]/dashboard', 'dashboard.vue')
      node.setCustomRouteBlock('dashboard.vue', { path: 'overview' })

      expect(node.pathParams.map(param => param.paramName)).toEqual(['orgId'])
      expect(node.fullPath).toBe('/org/:orgId/overview')
    })

    it('adds the params of a relative override to the parent ones', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      const node = tree.insert('org/[orgId]/reports', 'reports.vue')
      node.setCustomRouteBlock('reports.vue', { path: ':year/:month' })

      expect(node.pathParams.map(param => param.paramName)).toEqual([
        'orgId',
        'year',
        'month',
      ])
      expect(node.fullPath).toBe('/org/:orgId/:year/:month')
    })

    it('replaces its own param with the one of a relative override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      const node = tree.insert('org/[orgId]/[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', { path: ':slug' })

      expect(node.pathParams.map(param => param.paramName)).toEqual([
        'orgId',
        'slug',
      ])
    })

    it('drops its own param when a relative override is static', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      const node = tree.insert('org/[orgId]/[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', { path: 'latest' })

      expect(node.pathParams.map(param => param.paramName)).toEqual(['orgId'])
    })

    it('keeps params of all ancestors on a relative override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      tree.insert('org/[orgId]/projects/[projectId]', '[projectId].vue')
      const node = tree.insert(
        'org/[orgId]/projects/[projectId]/settings',
        'settings.vue'
      )
      node.setCustomRouteBlock('settings.vue', { path: 'config/:section' })

      expect(node.pathParams.map(param => param.paramName)).toEqual([
        'orgId',
        'projectId',
        'section',
      ])
    })

    it('keeps parent params when a relative override adds a parser', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('org/[orgId]', 'org/[orgId].vue')
      const node = tree.insert('org/[orgId]/posts', 'posts.vue')
      node.setCustomRouteBlock('posts.vue', {
        path: ':page',
        params: { path: { page: 'int' } },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'orgId', parser: null }),
        expect.objectContaining({ paramName: 'page', parser: 'int' }),
      ])
    })

    it('preserves parser, optional, repeatable, and splat metadata from custom path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('x/y', 'x/y.vue')
      node.setCustomRouteBlock('x/y.vue', {
        path: '/docs/:chapters+/:tags*/:path(.*)',
        params: {
          path: {
            chapters: 'int',
          },
        },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({
          type: 'path',
          paramName: 'chapters',
          parser: 'int',
          modifier: '+',
          optional: false,
          repeatable: true,
          isSplat: false,
        }),
        expect.objectContaining({
          type: 'path',
          paramName: 'tags',
          modifier: '*',
          optional: true,
          repeatable: true,
          isSplat: false,
        }),
        expect.objectContaining({
          type: 'path',
          paramName: 'path',
          modifier: '',
          optional: false,
          repeatable: false,
          isSplat: true,
        }),
      ])
    })

    it('stops inheriting parent path params on an absolute path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      tree.insert('org/[orgId]', 'org/[orgId].vue')

      const child = tree.insert(
        'org/[orgId]/dashboard',
        'org/[orgId]/dashboard.vue'
      )
      child.setCustomRouteBlock('org/[orgId]/dashboard.vue', {
        path: '/dash/:id',
      })

      // `orgId` cannot be reached from `/dash/:id`
      expect(child.pathParams.map(param => param.paramName)).toEqual(['id'])
      expect(child.params.map(param => param.paramName)).toEqual(['id'])
    })

    it('inherits parent query params', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      const parent = tree.insert('org/[orgId]', 'org/[orgId].vue')
      parent.setCustomRouteBlock('org/[orgId].vue', {
        params: {
          query: {
            q: {},
          },
        },
      })

      const child = tree.insert(
        'org/[orgId]/dashboard',
        'org/[orgId]/dashboard.vue'
      )
      child.setCustomRouteBlock('org/[orgId]/dashboard.vue', {
        params: {
          query: {
            tab: {},
          },
        },
      })

      expect(child.params.map(param => param.paramName)).toEqual([
        'orgId',
        'q',
        'tab',
      ])
    })

    // query params are matched for the whole chain of records, so `q` survives
    // an absolute override: only path param inheritance stops at the boundary
    it('inherits parent query params across an absolute path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      const parent = tree.insert('org/[orgId]', 'org/[orgId].vue')
      parent.setCustomRouteBlock('org/[orgId].vue', {
        params: {
          query: {
            q: {},
          },
        },
      })

      const child = tree.insert(
        'org/[orgId]/dashboard',
        'org/[orgId]/dashboard.vue'
      )
      child.setCustomRouteBlock('org/[orgId]/dashboard.vue', {
        path: '/dash/:id',
        params: {
          query: {
            tab: {},
          },
        },
      })

      // `orgId` is gone with the path, but the parent record is still matched
      // so its query params still apply
      expect(child.params.map(param => param.paramName)).toEqual([
        'id',
        'q',
        'tab',
      ])
      expect(child.queryParams.map(param => param.paramName)).toEqual([
        'q',
        'tab',
      ])
    })

    it('keeps inheriting parent params on a relative path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      const parent = tree.insert('org/[orgId]', 'org/[orgId].vue')
      parent.setCustomRouteBlock('org/[orgId].vue', {
        params: {
          query: {
            q: {},
          },
        },
      })

      const child = tree.insert(
        'org/[orgId]/reports',
        'org/[orgId]/reports.vue'
      )
      child.setCustomRouteBlock('org/[orgId]/reports.vue', {
        path: ':id',
        params: {
          query: {
            tab: {},
          },
        },
      })

      expect(child.pathParams.map(param => param.paramName)).toEqual([
        'orgId',
        'id',
      ])
      // `params` groups all path params before the query ones
      expect(child.params.map(param => param.paramName)).toEqual([
        'orgId',
        'id',
        'q',
        'tab',
      ])
    })

    it('stops at the closest ancestor with an absolute path override', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      tree.insert('org/[orgId]', 'org/[orgId].vue')

      const middle = tree.insert(
        'org/[orgId]/projects/[projectId]',
        'org/[orgId]/projects/[projectId].vue'
      )
      middle.setCustomRouteBlock('org/[orgId]/projects/[projectId].vue', {
        path: '/p/:projectId',
      })

      const leaf = tree.insert(
        'org/[orgId]/projects/[projectId]/settings/[section]',
        'org/[orgId]/projects/[projectId]/settings/[section].vue'
      )

      // `orgId` is left out: it is above the `/p/:projectId` boundary
      expect(leaf.pathParams.map(param => param.paramName)).toEqual([
        'projectId',
        'section',
      ])
    })
  })

  it('removes trailing slash from path but not from name', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('a/index', 'a/index.vue')
    tree.insert('a/a', 'a/a.vue')
    let child = tree.children.get('a')!
    expect(child).toBeDefined()
    expect(child.fullPath).toBe('/a')

    child = tree.children.get('a')!.children.get('index')!
    expect(child).toBeDefined()
    expect(child.name).toBe('/a/')
    expect(child.fullPath).toBe('/a')

    // it stays the same with a parent component in the parent route record
    tree.insert('a', 'a.vue')
    child = tree.children.get('a')!.children.get('index')!
    expect(child).toBeDefined()
    expect(child.name).toBe('/a/')
    expect(child.fullPath).toBe('/a')
  })

  it('strips groups from file paths', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('(home)', '(home).vue')
    let child = tree.children.get('(home)')!
    expect(child).toBeDefined()
    expect(child.path).toBe('/')
    expect(child.fullPath).toBe('/')
  })

  it('strips groups from nested file paths', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('nested/(home)', 'nested/(home).vue')
    let child = tree.children.get('nested')!
    expect(child).toBeDefined()

    child = child.children.get('(home)')!
    expect(child).toBeDefined()
    expect(child.path).toBe('')
    expect(child.fullPath).toBe('/nested')
  })

  it('strips groups in folders', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('(group)/a', '(group)/a.vue')
    tree.insert('(group)/index', '(group)/index.vue')

    const group = tree.children.get('(group)')!
    expect(group).toBeDefined()
    expect(group.path).toBe('/')

    const a = group.children.get('a')!
    expect(a).toBeDefined()
    expect(a.fullPath).toBe('/a')

    const index = group.children.get('index')!
    expect(index).toBeDefined()
    expect(index.fullPath).toBe('/')
  })

  it('strips groups in nested folders', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('nested/(nested-group)/a', 'nested/(nested-group)/a.vue')
    tree.insert(
      'nested/(nested-group)/index',
      'nested/(nested-group)/index.vue'
    )

    const rootNode = tree.children.get('nested')!
    expect(rootNode).toBeDefined()
    expect(rootNode.path).toBe('/nested')

    const nestedGroupNode = rootNode.children.get('(nested-group)')!
    expect(nestedGroupNode).toBeDefined()
    // nested groups have an empty path
    expect(nestedGroupNode.path).toBe('')
    expect(nestedGroupNode.fullPath).toBe('/nested')

    const aNode = nestedGroupNode.children.get('a')!
    expect(aNode).toBeDefined()
    expect(aNode.fullPath).toBe('/nested/a')

    const indexNode = nestedGroupNode.children.get('index')!
    expect(indexNode).toBeDefined()
    expect(indexNode.fullPath).toBe('/nested')
  })

  it('warns if the closing group is missing', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    tree.insert('(home', '(home).vue')
    expect(`"(home" is missing the closing ")"`).toHaveBeenWarned()
  })

  it('overrides existing properties with setCustomRouteBlock', () => {
    const tree = createRootTreeNode(RESOLVED_OPTIONS)
    const page = tree.insert('page', 'page.vue')
    page.setCustomRouteBlock('page.vue', {
      alias: ['/home'],
      name: 'Page',
    })
    // same as editing the file
    page.setCustomRouteBlock('page.vue', {
      // we drop the name
      alias: ['/other'],
    })
    expect(page.alias).toEqual(['/other'])
    expect(page.name).toBe('/page')
  })

  describe('path regexp', () => {
    function checkRegexp(
      path: string,
      expectedRe: string | RegExp,
      {
        options,
        matcherParts,
      }: {
        options?: Options
        matcherParts?: TreeNodeValueMatcherPart
      }
    ) {
      const node = createRootTreeNode(
        options
          ? resolveOptions({ caseSensitive: true, ...options })
          : RESOLVED_OPTIONS
      ).insert(path, path + '.vue')
      expect(node.regexp).toBe(String(expectedRe))
      if (matcherParts) {
        expect(node.matcherPatternPathDynamicParts).toEqual(matcherParts)
      }
    }

    it('generates static paths', () => {
      checkRegexp('abc', '/^\\/abc$/', {})
    })

    it('works with multiple segments', () => {
      checkRegexp('a/b/c', '/^\\/a\\/b\\/c$/', {})
    })

    describe('basic params [id] in all positions', () => {
      it('only segment', () => {
        checkRegexp('[id]', '/^\\/([^/]+?)$/', {
          matcherParts: [1],
        })
      })

      it('first position', () => {
        checkRegexp('[id]/static', '/^\\/([^/]+?)\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('sub segment first position', () => {
        checkRegexp('[id].static', '/^\\/([^/]+?)\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('middle position', () => {
        checkRegexp('static/[id]/more', '/^\\/static\\/([^/]+?)\\/more$/', {
          matcherParts: ['static', 1, 'more'],
        })
      })

      it('sub segment middle position', () => {
        checkRegexp('static.[id].more', '/^\\/static\\/([^/]+?)\\/more$/', {
          matcherParts: ['static', 1, 'more'],
        })
      })

      it('last position', () => {
        checkRegexp('static/[id]', '/^\\/static\\/([^/]+?)$/', {
          matcherParts: ['static', 1],
        })
      })

      it('sub segment last position', () => {
        checkRegexp('static.[id]', '/^\\/static\\/([^/]+?)$/', {
          matcherParts: ['static', 1],
        })
      })
    })

    describe('optional params [[id]] in all positions', () => {
      it('only segment', () => {
        checkRegexp('[[id]]', '/^\\/([^/]+?)?$/', {
          matcherParts: [1],
        })
      })

      it('first position', () => {
        checkRegexp('[[id]]/static', '/^(?:\\/([^/]+?))?\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('sub segment first position', () => {
        checkRegexp('[[id]].static', '/^(?:\\/([^/]+?))?\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('middle position', () => {
        checkRegexp(
          'static/[[id]]/more',
          '/^\\/static(?:\\/([^/]+?))?\\/more$/',
          {
            matcherParts: ['static', 1, 'more'],
          }
        )
      })

      it('sub segment middle position', () => {
        checkRegexp(
          'static.[[id]].more',
          '/^\\/static(?:\\/([^/]+?))?\\/more$/',
          { matcherParts: ['static', 1, 'more'] }
        )
      })

      it('last position', () => {
        checkRegexp('static/[[id]]', '/^\\/static(?:\\/([^/]+?))?$/', {
          matcherParts: ['static', 1],
        })
      })

      it('sub segment last position', () => {
        checkRegexp('static.[[id]]', '/^\\/static(?:\\/([^/]+?))?$/', {
          matcherParts: ['static', 1],
        })
      })
    })

    describe('repeatable params [id]+ in all positions', () => {
      it('only segment', () => {
        checkRegexp('[id]+', '/^\\/(.+?)$/', {
          matcherParts: [1],
        })
      })

      it('first position', () => {
        checkRegexp('[id]+/static', '/^\\/(.+?)\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('middle position', () => {
        checkRegexp('static/[id]+/more', '/^\\/static\\/(.+?)\\/more$/', {
          matcherParts: ['static', 1, 'more'],
        })
      })

      it('last position', () => {
        checkRegexp('static/[id]+', '/^\\/static\\/(.+?)$/', {
          matcherParts: ['static', 1],
        })
      })
    })

    describe('optional repeatable params [[id]]+ in all positions', () => {
      it('only segment', () => {
        checkRegexp('[[id]]+', '/^\\/(.+?)?$/', {
          matcherParts: [1],
        })
      })

      it('first position', () => {
        checkRegexp('[[id]]+/static', '/^(?:\\/(.+?))?\\/static$/', {
          matcherParts: [1, 'static'],
        })
      })

      it('middle position', () => {
        checkRegexp(
          'static/[[id]]+/more',
          '/^\\/static(?:\\/(.+?))?\\/more$/',
          {
            matcherParts: ['static', 1, 'more'],
          }
        )
      })

      it('last position', () => {
        checkRegexp('static/[[id]]+', '/^\\/static(?:\\/(.+?))?$/', {
          matcherParts: ['static', 1],
        })
      })
    })

    it('works with multiple params', () => {
      checkRegexp('a/[b]/[c]', '/^\\/a\\/([^/]+?)\\/([^/]+?)$/', {
        matcherParts: ['a', 1, 1],
      })
    })

    it('works with segments', () => {
      checkRegexp('a/a-[b]-c-[d]', '/^\\/a\\/a-([^/]+?)-c-([^/]+?)$/', {
        matcherParts: ['a', ['a-', 1, '-c-', 1]],
      })
    })

    it('keeps hex character codes in segments with params', () => {
      checkRegexp('[id][x+2E]json', '/^\\/([^/]+?)\\.json$/', {
        matcherParts: [[1, '.', 'json']],
      })
    })

    it('escapes | in static parts', () => {
      checkRegexp('a|b', '/^\\/a\\|b$/', {})
      checkRegexp('[x+7C]admin', '/^\\/\\|admin$/', {})
      checkRegexp('[a]-[x+7C][b]', '/^\\/([^/]+?)-\\|([^/]+?)$/', {
        matcherParts: [[1, '-', '|', 1]],
      })
    })

    it('works with a catch all route', () => {
      checkRegexp('[...all]', '/^\\/(.*)$/', {
        matcherParts: [0],
      })
    })

    it('works with a splat param with a prefix', () => {
      checkRegexp('a/some-[id]/[...all]', '/^\\/a\\/some-([^/]+?)\\/(.*)$/', {
        matcherParts: ['a', ['some-', 1], 0],
      })
    })

    it('closes the group of an optional splat', () => {
      checkRegexp('files/[[...path]]', '/^\\/files(?:\\/(.*))?$/', {
        matcherParts: ['files', 0],
      })
    })

    it('adds one slash before a leading optional param of a sub segment', () => {
      checkRegexp('item/[[id]]-edit', '/^\\/item\\/([^/]+?)?-edit$/', {
        matcherParts: ['item', [1, '-edit']],
      })
    })

    it('keeps the slash in the group of a dot nested optional param', () => {
      checkRegexp('item/[[id]].foo', '/^\\/item(?:\\/([^/]+?))?\\/foo$/', {
        matcherParts: ['item', 1, 'foo'],
      })
    })

    it('matches a dot nested optional param followed by static text like a folder', () => {
      checkRegexp('a.[[id]]-x.b', String.raw`/^\/a\/([^/]+?)?-x\/b$/`, {
        matcherParts: ['a', [1, '-x'], 'b'],
      })
    })

    it('splits dot nested static strings with a middle slash', () => {
      checkRegexp(
        'a.b.[[id]].c.d',
        String.raw`/^\/a\/b(?:\/([^/]+?))?\/c\/d$/`,
        { matcherParts: ['a', 'b', 1, 'c', 'd'] }
      )
    })

    it('splits dot nested static strings around an optional repeatable param', () => {
      checkRegexp(
        'static.[[id]]+.more',
        String.raw`/^\/static(?:\/(.+?))?\/more$/`,
        { matcherParts: ['static', 1, 'more'] }
      )
    })

    it('splits dot nested static strings around an optional splat', () => {
      checkRegexp(
        'files.[[...path]].x',
        String.raw`/^\/files(?:\/(.*))?\/x$/`,
        { matcherParts: ['files', 0, 'x'] }
      )
    })

    it('unescapes static parts of a parsed path', () => {
      const node =
        createRootTreeNode(RESOLVED_OPTIONS).insertParsedPath('foo\\:bar')
      expect(node.regexp).toBe('/^\\/foo:bar$/')
      expect(node.matcherPatternPathDynamicParts).toEqual(['foo:bar'])
      // legacy routes are parsed at runtime
      expect(node.fullPath).toBe('/foo\\:bar')
    })

    it('encodes static parts of a parsed path', () => {
      const node =
        createRootTreeNode(RESOLVED_OPTIONS).insertParsedPath('café/:id')
      expect(node.regexp).toBe('/^\\/caf%C3%A9\\/([^/]+?)$/')
      expect(node.matcherPatternPathDynamicParts).toEqual(['caf%C3%A9', 1])
    })

    it('keeps encoded sequences in static parts of a parsed path', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insertParsedPath('caf%C3%A9/:id')
      expect(node.regexp).toBe('/^\\/caf%C3%A9\\/([^/]+?)$/')
      expect(node.matcherPatternPathDynamicParts).toEqual(['caf%C3%A9', 1])
      // a lone `%` is not a valid escape
      expect(
        tree.insertParsedPath('100%').matcherPatternPathDynamicParts
      ).toEqual(['100%25'])
    })

    it('keeps a literal index in a parsed path', () => {
      const node =
        createRootTreeNode(RESOLVED_OPTIONS).insertParsedPath('index')
      expect(node.fullPath).toBe('/index')
    })

    it('keeps the slash in the group of a leading optional param of a parsed path', () => {
      const node =
        createRootTreeNode(RESOLVED_OPTIONS).insertParsedPath(':id?/foo')
      expect(node.regexp).toBe('/^(?:\\/([^/]+?))?\\/foo$/')
      expect(node.matcherPatternPathDynamicParts).toEqual([1, 'foo'])
    })

    it('ends with the trailingSlash option', () => {
      const always = { options: { trailingSlash: 'always' as const } }
      checkRegexp('[[lang]]', String.raw`/^\/(?:([^/]+?)\/)?$/`, always)
      checkRegexp(
        '[[a]]/[[b]]',
        String.raw`/^(?:\/([^/]+?))?(?:\/([^/]+?))?\/$/`,
        always
      )
      checkRegexp('[[...path]]', String.raw`/^\/(.*)?$/`, always)
      checkRegexp('[...path]/index', String.raw`/^\/(.*)$/`, always)
      checkRegexp('a/[[id]]', String.raw`/^\/a(?:\/([^/]+?))?\/?$/`, {
        options: { trailingSlash: 'ignore' },
      })
    })

    describe('path override', () => {
      it.each<[string, string, string, TreeNodeValueMatcherPart]>([
        ['[id]', '/foo/:id', String.raw`/^\/foo\/([^/]+?)$/`, ['foo', 1]],
        ['[id]', 'foo/:id', String.raw`/^\/foo\/([^/]+?)$/`, ['foo', 1]],
        ['[id]', ':id-x', String.raw`/^\/([^/]+?)-x$/`, [[1, '-x']]],
        [
          'shop/[id]',
          '/shop/:a/:b',
          String.raw`/^\/shop\/([^/]+?)\/([^/]+?)$/`,
          ['shop', 1, 1],
        ],
        [
          'about',
          '/about/:section?',
          String.raw`/^\/about(?:\/([^/]+?))?$/`,
          ['about', 1],
        ],
        // absolute: drops the parents
        [
          'users/[id]/posts',
          '/posts/:postId',
          String.raw`/^\/posts\/([^/]+?)$/`,
          ['posts', 1],
        ],
        // relative: appended to the parents
        [
          'users/[id]/posts',
          'articles/:postId',
          String.raw`/^\/users\/([^/]+?)\/articles\/([^/]+?)$/`,
          ['users', 1, 'articles', 1],
        ],
        [
          'files/[id]',
          '/files/:path(.*)*',
          String.raw`/^\/files(?:\/(.*))?$/`,
          ['files', 0],
        ],
        [
          'item/[id]',
          '/item/:id?-edit',
          String.raw`/^\/item\/([^/]+?)?-edit$/`,
          ['item', [1, '-edit']],
        ],
        // inline regexps
        [
          '[id]',
          '/foo/:id([0-9]+)',
          String.raw`/^\/foo\/([0-9]+)$/`,
          ['foo', 2],
        ],
        [
          '[id]',
          String.raw`/foo/:id(\d+)`,
          String.raw`/^\/foo\/(\d+)$/`,
          ['foo', 2],
        ],
        [
          '[id]',
          String.raw`/foo/:id(\d+(?:-\d+\))`,
          String.raw`/^\/foo\/(\d+(?:-\d+))$/`,
          ['foo', 2],
        ],
        [
          '[id]',
          '/foo/:id([0-9]+)+',
          String.raw`/^\/foo\/((?:[0-9]+)(?:\/(?:[0-9]+))*)$/`,
          ['foo', 2],
        ],
      ])('uses the override of %s: %s', (file, path, re, parts) => {
        const node = createRootTreeNode(RESOLVED_OPTIONS).insert(
          file,
          file + '.vue'
        )
        node.value.setOverride(file, { path })

        expect(node.regexp).toBe(re)
        expect(node.matcherPatternPathDynamicParts).toEqual(parts)
      })

      it('uses the params.path regexp of a param of the override', () => {
        const node = createRootTreeNode(RESOLVED_OPTIONS).insert(
          '[id]',
          '[id].vue'
        )
        node.value.setOverride('[id]', {
          path: '/item/:slug',
          params: { path: { slug: { re: '\\d+' } } },
        })

        expect(node.regexp).toBe(String.raw`/^\/item\/(\d+)$/`)
      })
    })

    describe('group', () => {
      it('handles multiple groups after param', () => {
        checkRegexp('[username]/(user-home)/(nested)', /^\/([^/]+?)$/, {
          matcherParts: [1],
        })
      })

      it('handles group after param with nested static', () => {
        checkRegexp('[username]/(user)/profile', /^\/([^/]+?)\/profile$/, {
          matcherParts: [1, 'profile'],
        })
      })

      it('handles group before param', () => {
        checkRegexp('(admin)/[id]', /^\/([^/]+?)$/, {
          matcherParts: [1],
        })
      })

      it('handles group between static and param', () => {
        checkRegexp('users/(auth)/[id]', /^\/users\/([^/]+?)$/, {
          matcherParts: ['users', 1],
        })
      })

      it('handles group between two params', () => {
        checkRegexp('[org]/(settings)/[id]', /^\/([^/]+?)\/([^/]+?)$/, {
          matcherParts: [1, 1],
        })
      })

      it('handles group between static segments', () => {
        checkRegexp('users/(group)/profile', /^\/users\/profile$/, {
          matcherParts: ['users', 'profile'],
        })
      })

      it('handles optional param followed by group', () => {
        checkRegexp('[[id]]/(admin)/settings', /^(?:\/([^/]+?))?\/settings$/, {
          matcherParts: [1, 'settings'],
        })
      })

      it('handles deeply nested groups', () => {
        checkRegexp('app/(dashboard)/(analytics)/[id]', /^\/app\/([^/]+?)$/, {
          matcherParts: ['app', 1],
        })
      })
    })
  })

  describe('endsWithSplat', () => {
    function checkEndsWithSplat(path: string, expected: boolean) {
      const node = createRootTreeNode(RESOLVED_OPTIONS).insert(
        path,
        path + '.vue'
      )
      expect(node.endsWithSplat).toBe(expected)
    }

    it('is true for a splat segment', () => {
      checkEndsWithSplat('[...path]', true)
      checkEndsWithSplat('a/[...path]', true)
    })

    it('is true when a static sub segment precedes the splat', () => {
      checkEndsWithSplat('prefix-[...path]', true)
    })

    it('is false when a static sub segment follows the splat', () => {
      checkEndsWithSplat('[...path]-end', false)
    })

    it('is false when a param sub segment follows the splat', () => {
      checkEndsWithSplat('[...path]-[id]', false)
    })

    it('is true for an index or group child of a splat segment', () => {
      checkEndsWithSplat('[...path]/index', true)
      checkEndsWithSplat('a/[...path]/(group)', true)
      checkEndsWithSplat('[...path]/(group)/index', true)
    })

    it('is false for a child of a splat segment', () => {
      checkEndsWithSplat('[...path]/other', false)
      checkEndsWithSplat('[...path]/[id]', false)
    })

    it('is false without a splat', () => {
      checkEndsWithSplat('about', false)
      checkEndsWithSplat('[id]', false)
      checkEndsWithSplat('[id]+', false)
    })
  })

  // TODO: check warns with different order
  it.todo(`warns when a group's path conflicts with an existing file`)

  it('uses decoded segments in pascal case names', () => {
    const tree = createRootTreeNode(
      resolveOptions({ getRouteName: getPascalCaseRouteName })
    )
    expect(tree.insert('café', 'café.vue').name).toBe('Café')
    expect(tree.insert('[x+25]', '[x+25].vue').name).toBe('%')
  })

  describe('dot nesting', () => {
    it('transforms dots into nested routes by default', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('users.new', 'users.new.vue')
      expect(tree.children.size).toBe(1)
      const users = tree.children.get('users.new')!
      expect(users.value).toMatchObject({
        rawSegment: 'users.new',
        pathSegment: 'users/new',
        fullPath: '/users/new',
        _type: TreeNodeType.static,
      })
    })

    it('can ignore dot nesting', () => {
      const tree = createRootTreeNode({
        ...RESOLVED_OPTIONS,
        pathParser: {
          dotNesting: false,
        },
      })
      tree.insert('1.2.3-lesson', '1.2.3-lesson.vue')
      expect(tree.children.size).toBe(1)
      const lesson = tree.children.get('1.2.3-lesson')!

      expect(lesson.value).toMatchObject({
        rawSegment: '1.2.3-lesson',
        pathSegment: '1.2.3-lesson',
        fullPath: '/1.2.3-lesson',
        _type: TreeNodeType.static,
      })
    })
  })

  describe('Query params from definePage', () => {
    it('extracts query params from route overrides', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users', 'users.vue')

      // Simulate definePage params extraction
      node.setCustomRouteBlock('users.vue', {
        params: {
          query: {
            search: {},
            limit: { parser: 'int', default: '10' },
            tags: { parser: 'bool' },
            other: { default: '"defaultValue"' },
          },
        },
      })

      expect(node.queryParams).toEqual([
        {
          type: 'query',
          paramName: 'search',
          parser: null,
          format: null,
          defaultValue: undefined,
        },
        {
          type: 'query',
          paramName: 'limit',
          parser: 'int',
          format: null,
          defaultValue: '10',
        },
        {
          type: 'query',
          paramName: 'tags',
          parser: 'bool',
          format: null,
          defaultValue: undefined,
        },
        {
          type: 'query',
          paramName: 'other',
          parser: null,
          format: null,
          defaultValue: '"defaultValue"',
        },
      ])
    })

    it('returns empty array when no query params defined', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('about', 'about.vue')

      expect(node.queryParams).toEqual([])
    })

    it('node.queryParams includes the query params from the parents', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const parent = tree.insert('org', 'org.vue')
      parent.setCustomRouteBlock('org.vue', {
        params: { query: { q: {} } },
      })
      const child = tree.insert('org/[orgId]', 'org/[orgId].vue')
      child.setCustomRouteBlock('org/[orgId].vue', {
        params: { query: { tab: {} } },
      })

      // the query is matched for the whole chain of records
      expect(child.queryParams.map(param => param.paramName)).toEqual([
        'q',
        'tab',
      ])
      // while `node.value` stays specific to the node
      expect(child.value.queryParams.map(param => param.paramName)).toEqual([
        'tab',
      ])
      expect(child.params.map(param => param.paramName)).toEqual([
        'orgId',
        'q',
        'tab',
      ])
    })

    it('params includes both path and query params', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('posts/[id]', 'posts/[id].vue')

      node.setCustomRouteBlock('posts/[id].vue', {
        params: {
          query: {
            tab: {},
            expand: { parser: 'bool', default: 'false' },
          },
        },
      })

      // Should have 1 path param + 2 query params
      expect(node.params).toHaveLength(3)
      expect(node.params[0]).toMatchObject({ paramName: 'id' }) // path param
      expect(node.params[1]).toMatchObject({
        type: 'query',
        paramName: 'tab',
        parser: null,
        format: null,
        defaultValue: undefined,
      }) // query param
      expect(node.params[2]).toMatchObject({
        type: 'query',
        paramName: 'expand',
        parser: 'bool',
        format: null,
        defaultValue: 'false',
      }) // query param
    })
  })

  describe('Path param parsers from definePage', () => {
    it('applies a parser from definePage to a plain path param', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('events/[when]', 'events/[when].vue')

      node.setCustomRouteBlock('events/[when].vue', {
        params: { path: { when: 'date' } },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'when', parser: 'date' }),
      ])
    })

    it('definePage path parser overrides the filename parser', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('events/[when=int]', 'events/[when=int].vue')

      node.setCustomRouteBlock('events/[when=int].vue', {
        params: { path: { when: 'date' } },
      })

      expect(node.pathParams[0]).toMatchObject({
        type: 'path',
        paramName: 'when',
        parser: 'date',
      })
      expect('VUE_ROUTER_B0021').toHaveBeenWarned()
    })

    it('does not warn when only the filename declares a parser', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('events/[when=int]', 'events/[when=int].vue')

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'when', parser: 'int' }),
      ])
      expect('VUE_ROUTER_B0021').not.toHaveBeenWarned()
    })

    it('leaves untouched path params when override only mentions some', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[a]-[b=int]', '[a]-[b=int].vue')

      node.setCustomRouteBlock('[a]-[b=int].vue', {
        params: { path: { a: 'date' } },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'a', parser: 'date' }),
        expect.objectContaining({ paramName: 'b', parser: 'int' }),
      ])
    })

    it('removes the filename parser when the override is null', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('events/[when=int]', 'events/[when=int].vue')

      node.setCustomRouteBlock('events/[when=int].vue', {
        params: { path: { when: null } },
      })

      expect(node.pathParams[0]).toMatchObject({
        type: 'path',
        paramName: 'when',
        parser: null,
      })
    })

    it('restores the filename parser when the override is removed', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id=int]', '[id=int].vue')
      node.setCustomRouteBlock('[id=int].vue', {
        params: { path: { id: null } },
      })
      expect(node.pathParams).toMatchObject([{ parser: null }])

      node.setCustomRouteBlock('[id=int].vue', {})
      expect(node.pathParams).toMatchObject([{ parser: 'int' }])
    })

    it('warns again when the overrides change', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id=int]', '[id=int].vue')
      node.setCustomRouteBlock('[id=int].vue', {
        params: { path: { id: 'uuid' } },
      })
      expect(node.pathParams).toMatchObject([{ parser: 'uuid' }])
      expect('VUE_ROUTER_B0021').toHaveBeenWarnedTimes(1)

      node.setCustomRouteBlock('[id=int].vue', {
        params: { path: { id: 'date' } },
      })
      expect(node.pathParams).toMatchObject([{ parser: 'date' }])
      expect('VUE_ROUTER_B0021').toHaveBeenWarnedTimes(2)
    })
  })

  describe('Path param custom regexp from definePage', () => {
    it('restores the default regexp when the override is removed', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', {
        params: { path: { id: { re: '\\d+' } } },
      })
      expect(node.regexp).toBe('/^\\/(\\d+)$/')

      node.setCustomRouteBlock('[id].vue', {})
      expect(node.pathParams).toMatchObject([{ re: null }])
      expect(node.regexp).toBe('/^\\/([^/]+?)$/')
    })

    it('keeps the regexp source in the param', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: '@\\w+' } } },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'org', re: '@\\w+' }),
      ])
    })

    it('defaults the regexp to null', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: null } } },
      })

      expect(node.pathParams).toEqual([
        expect.objectContaining({ paramName: 'org', re: null }),
      ])
      expect(tree.insert('[id]', '[id].vue').pathParams).toEqual([
        expect.objectContaining({ paramName: 'id', re: null }),
      ])
    })

    it('keeps the parser along the regexp', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users/[id]', 'users/[id].vue')
      node.setCustomRouteBlock('users/[id].vue', {
        params: { path: { id: { parser: 'int', re: '\\d{3}' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ parser: 'int', re: '\\d{3}' })
    })

    it('keeps the filename parser when only the regexp is set', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id=int]', '[id=int].vue')
      node.setCustomRouteBlock('[id=int].vue', {
        params: { path: { id: { re: '\\d+' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ parser: 'int', re: '\\d+' })
      expect('VUE_ROUTER_B0021').not.toHaveBeenWarned()
    })

    it('prefers the params.path regexp over the inline one and warns', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', {
        path: '/foo/:id([0-9]+)',
        params: { path: { id: { re: '[a-z]+' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: '[a-z]+' })
      expect(node.regexp).toBe(String.raw`/^\/foo\/([a-z]+)$/`)
      expect('VUE_ROUTER_B0025').toHaveBeenWarnedTimes(1)
      // only once per param
      node.pathParams
      expect('VUE_ROUTER_B0025').toHaveBeenWarnedTimes(1)
    })

    it('still validates the params.path regexp that replaces the inline one', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', {
        path: '/foo/:id([0-9]+)',
        params: { path: { id: { re: '(a)' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: null })
      expect('VUE_ROUTER_B0025').toHaveBeenWarned()
      expect('VUE_ROUTER_B0023').toHaveBeenWarned()
    })

    it('does not warn when only the path declares a regexp', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[id]', '[id].vue')
      node.setCustomRouteBlock('[id].vue', {
        path: '/foo/:id([0-9]+)',
        params: { path: { id: 'int' } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: '[0-9]+', parser: 'int' })
      expect('VUE_ROUTER_B0025').not.toHaveBeenWarned()
    })

    it('ignores regexps with capturing groups', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: '(@)\\w+' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: null })
      expect('VUE_ROUTER_B0023').toHaveBeenWarned()
    })

    it('ignores invalid regexps', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: '[a-' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: null })
      expect('VUE_ROUTER_B0023').toHaveBeenWarned()
    })

    it('ignores regexps that match an empty value', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: 'a*' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: null })
      expect('VUE_ROUTER_B0023').toHaveBeenWarned()
    })

    it('warns when a repeatable param regexp can match a slash', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[parts]+', '[parts]+.vue')
      node.setCustomRouteBlock('[parts]+.vue', {
        params: { path: { parts: { re: '.+' } } },
      })

      // the regexp is kept
      expect(node.pathParams[0]).toMatchObject({ re: '.+' })
      expect('VUE_ROUTER_B0024').toHaveBeenWarned()
    })

    it('does not warn when a repeatable param regexp cannot match a slash', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[parts]+', '[parts]+.vue')
      node.setCustomRouteBlock('[parts]+.vue', {
        params: { path: { parts: { re: '[^/]+' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: '[^/]+' })
      expect('VUE_ROUTER_B0024').not.toHaveBeenWarned()
    })

    it('does not warn when a non repeatable param regexp can match a slash', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: '.+' } } },
      })

      expect(node.pathParams[0]).toMatchObject({ re: '.+' })
      expect('VUE_ROUTER_B0024').not.toHaveBeenWarned()
    })

    it('generates a valid regexp with unescaped slashes in the source', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('[org]', '[org].vue')
      node.setCustomRouteBlock('[org].vue', {
        params: { path: { org: { re: 'a/b' } } },
      })

      expect(node.regexp).toBe('/^\\/(a\\/b)$/')
    })
  })

  describe('_parent convention', () => {
    it('rejects a _parent file at the root', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)

      expect(() => tree.insert('_parent', '_parent.vue')).toThrow(/root/)
      expect('VUE_ROUTER_B0035').toHaveBeenWarned()
      expect(tree.isRoot()).toBe(true)
      expect(tree.children.size).toBe(0)
    })

    it('handles _parent.vue as parent component', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent', 'admin/_parent.vue')

      const admin = tree.children.get('admin')!
      expect(admin).toBeDefined()
      expect(admin.value.components.get('default')).toBe('admin/_parent.vue')
      expect(admin.children.has('_parent')).toBe(false) // No _parent child
      expect(admin.fullPath).toBe('/admin')
    })

    it('handles _parent.vue with sibling routes', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent', 'admin/_parent.vue')
      tree.insert('admin/dashboard', 'admin/dashboard.vue')

      const admin = tree.children.get('admin')!
      expect(admin.value.components.get('default')).toBe('admin/_parent.vue')
      expect(admin.children.has('dashboard')).toBe(true)
      expect(admin.children.has('_parent')).toBe(false)
    })

    it('handles named views with _parent@viewName', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent@sidebar', 'admin/_parent@sidebar.vue')

      const admin = tree.children.get('admin')!
      expect(admin.value.components.get('sidebar')).toBe(
        'admin/_parent@sidebar.vue'
      )
    })

    it('treats _parent nodes as non matchable', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent', 'admin/_parent.vue')

      const admin = tree.children.get('admin')!
      expect(admin.name).toBe(false)
      expect(admin.isMatchable()).toBe(false)
    })

    it('honors explicit name overrides for _parent', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const admin = tree.insert('admin/_parent', 'admin/_parent.vue')
      admin.setCustomRouteBlock('admin/_parent.vue', { name: 'Admin' })

      expect(admin.name).toBe('Admin')
      expect(admin.isNamed()).toBe(true)
      expect(admin.isMatchable()).toBe(true)
    })

    it('removes _parent.vue correctly', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent', 'admin/_parent.vue')
      tree.insert('admin/dashboard', 'admin/dashboard.vue')

      tree.remove('admin/_parent')

      const admin = tree.children.get('admin')!
      expect(admin.value.components.size).toBe(0)
      expect(admin.children.has('dashboard')).toBe(true)
    })

    it('clears the overrides and definePage import of a removed _parent', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/index', 'users/index.vue')
      node.setCustomRouteBlock('users/_parent.vue', { path: '/members' })
      node.setDefinePageImport('users/_parent.vue', true)

      tree.remove('users/_parent')

      expect(node.path).toBe('/users')
      expect(node.name).toBe('/users')
      expect(node.needsDefinePageImport).toBe(false)
    })

    it('restores the route name only after removing the last _parent view', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const node = tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/_parent@sidebar', 'users/_parent@sidebar.vue')
      tree.insert('users/index', 'users/index.vue')

      tree.remove('users/_parent')
      expect(node.components).toEqual({ sidebar: 'users/_parent@sidebar.vue' })
      expect(node.name).toBe(false)

      tree.remove('users/_parent@sidebar')
      expect(node.name).toBe('/users')
    })

    it('keeps the active view when removing its same-name counterpart', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      const users = tree.insert('users', 'users.vue')
      const admin = tree.insert('admin/_parent', 'admin/_parent.vue')

      tree.remove('users/_parent')
      tree.remove('admin')

      expect(users.components).toEqual({ default: 'users.vue' })
      expect(admin.components).toEqual({ default: 'admin/_parent.vue' })
    })

    it('removes folder when _parent and all children removed', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('admin/_parent', 'admin/_parent.vue')
      tree.remove('admin/_parent')

      expect(tree.children.has('admin')).toBe(false)
    })

    it('handles deeply nested _parent', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('a/b/c/_parent', 'a/b/c/_parent.vue')

      const c = tree.children.get('a')!.children.get('b')!.children.get('c')!
      expect(c.value.components.get('default')).toBe('a/b/c/_parent.vue')
      expect(c.children.has('_parent')).toBe(false)
    })

    // https://github.com/vuejs/router/issues/2791
    it('does not report records with the same URL', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('foo', 'foo.vue')
      tree.insert('(group)/foo', '(group)/foo.vue')
      tree
        .insert('bar', 'bar.vue')
        .setCustomRouteBlock('bar.vue', { path: '/foo' })

      expect(collectReplacedFiles(tree)).toEqual([])
    })

    it('does not report routes deleted by extendRoute()', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('foo', 'foo.vue')
      new EditableTreeNode(
        tree.insert('foo@default', 'foo@default.vue')
      ).delete()

      expect(collectReplacedFiles(tree)).toEqual([])
    })

    it('reports files replaced in the same view', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('foo', 'foo.vue')
      tree.insert('foo@default', 'foo@default.vue')

      expect(collectReplacedFiles(tree)).toEqual([
        {
          fullPath: '/foo',
          used: ['foo.vue'],
          replaced: ['foo@default.vue'],
        },
      ])
    })

    it('uses the plain file over an explicit @default view', () => {
      const first = new RouteTree(RESOLVED_OPTIONS)
      first.insert('foo@default', 'foo@default.vue')
      expect(
        first.insert('foo', 'foo.vue').value.components.get('default')
      ).toBe('foo.vue')

      const second = new RouteTree(RESOLVED_OPTIONS)
      second.insert('foo', 'foo.vue')
      expect(
        second
          .insert('foo@default', 'foo@default.vue')
          .value.components.get('default')
      ).toBe('foo.vue')
    })

    it('does not report named views', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('posts/index', 'posts/index.vue')
      tree.insert('posts/index@header', 'posts/index@header.vue')

      expect(collectReplacedFiles(tree)).toEqual([])
    })

    it('reports the file replaced by _parent', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('nested', 'nested.vue')
      tree.insert('nested/_parent', 'nested/_parent.vue')
      // same URL as the parent but nested in it
      tree.insert('nested/index', 'nested/index.vue')
      tree.insert('nested/other', 'nested/other.vue')

      expect(collectReplacedFiles(tree)).toEqual([
        {
          fullPath: '/nested',
          used: ['nested/_parent.vue'],
          replaced: ['nested.vue'],
        },
      ])
    })

    it('uses _parent over the same-name file inserted after it', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('nested/_parent', 'nested/_parent.vue')
      const nested = tree.insert('nested', 'nested.vue')

      expect(nested.value.components.get('default')).toBe('nested/_parent.vue')
      expect(collectReplacedFiles(tree)).toEqual([
        {
          fullPath: '/nested',
          used: ['nested/_parent.vue'],
          replaced: ['nested.vue'],
        },
      ])
    })

    it('keeps nested children when removing same-name file', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('nested', 'nested.vue')
      tree.insert('nested/_parent', 'nested/_parent.vue')
      tree.insert('nested/index', 'nested/index.vue')
      tree.insert('nested/other', 'nested/other.vue')

      tree.removeChild('nested.vue')

      const nested = tree.children.get('nested')!
      expect(nested).toBeDefined()
      expect(nested.value.components.get('default')).toBe('nested/_parent.vue')
      expect(nested.children.has('index')).toBe(true)
      expect(nested.children.has('other')).toBe(true)
    })

    it('does not restore the same-name file when removing _parent', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('nested/_parent', 'nested/_parent.vue')
      tree.insert('nested', 'nested.vue')
      tree.insert('nested/child', 'nested/child.vue')

      tree.removeChild('nested/_parent.vue')

      const nested = tree.children.get('nested')!
      // nested.vue is still on disk but the tree is not rescanned
      expect(nested.value.components.has('default')).toBe(false)
      expect(nested.children.has('child')).toBe(true)
    })

    it('keeps _parent node when removing its last child', () => {
      const tree = new RouteTree(RESOLVED_OPTIONS)
      tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/[id]', 'users/[id].vue')

      tree.removeChild('users/[id].vue')

      expect(tree.children.get('users')?.value.components.get('default')).toBe(
        'users/_parent.vue'
      )
    })

    it('keeps _parent node when its last child deletes itself', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/[id]', 'users/[id].vue').delete()

      expect(tree.children.get('users')?.value.components.get('default')).toBe(
        'users/_parent.vue'
      )
    })
  })

  describe('Invalid param names in file names', () => {
    it('strips invalid characters from the param name', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      expect(tree.insert('[my-param!]', 'a.vue').value).toMatchObject({
        params: [{ paramName: 'myparam' }],
        fullPath: '/:myparam',
      })
      expect(tree.insert(`[a'"}\`;b]`, 'b.vue').value).toMatchObject({
        params: [{ paramName: 'ab' }],
        fullPath: '/:ab',
      })
      expect('VUE_ROUTER_B0027').toHaveBeenWarnedTimes(2)
    })

    it('keeps modifiers, splats, and parsers', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      expect(tree.insert('[[my-id]]+', 'a.vue').value).toMatchObject({
        params: [{ paramName: 'myid', optional: true, repeatable: true }],
        fullPath: '/:myid*',
      })
      expect(tree.insert('[...my-path]', 'b.vue').value).toMatchObject({
        params: [{ paramName: 'mypath', isSplat: true }],
        fullPath: '/:mypath(.*)',
      })
      expect(tree.insert('[my-id=int]', 'c.vue').value).toMatchObject({
        params: [{ paramName: 'myid', parser: 'int' }],
        fullPath: '/:myid',
      })
      expect('VUE_ROUTER_B0027').toHaveBeenWarnedTimes(3)
    })

    it('warns about empty param names', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      expect(tree.insert('[[]]+', 'a.vue').value).toMatchObject({
        params: [{ paramName: '' }],
      })
      expect('VUE_ROUTER_B0028').toHaveBeenWarnedTimes(1)

      // nothing left after stripping
      expect(tree.insert('[-]', 'b.vue').value).toMatchObject({
        params: [{ paramName: '' }],
      })
      expect('VUE_ROUTER_B0027').toHaveBeenWarnedTimes(1)
      expect('VUE_ROUTER_B0028').toHaveBeenWarnedTimes(2)
    })

    it('warns about repeatable params that are not a whole segment', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      tree.insert('set.[ids]+.other', 'a.vue').pathParams
      tree.insert('[[ids]]+', 'b.vue').pathParams
      expect('VUE_ROUTER_B0029').not.toHaveBeenWarned()

      tree.insert('rep-[ids]+', 'c.vue').pathParams
      tree.insert('[[ids]]+-end', 'd.vue').pathParams
      expect('VUE_ROUTER_B0029').toHaveBeenWarnedTimes(2)
    })
  })

  describe('Empty parameter names', () => {
    it('assigns default name "pathMatch" to empty parameter names', () => {
      const tree = createRootTreeNode(RESOLVED_OPTIONS)
      let node = tree.insertParsedPath('/:()bar', 'test.vue')

      expect(
        'Invalid parameter in path "/:()bar": parameter name cannot be empty'
      ).toHaveBeenWarned()
      // The empty param gets assigned the default name "pathMatch"
      expect(node.value.isParam()).toBe(true)
      if (node.value.isParam()) {
        expect(node.value.pathParams).toHaveLength(1)
        expect(node.value.pathParams[0]).toMatchObject({
          type: 'path',
          paramName: 'pathMatch',
        })
      }

      // Empty param at the start - gets default name
      node = tree.insertParsedPath('/:()', 'test1.vue')
      expect(
        'Invalid parameter in path "/:()": parameter name cannot be empty'
      ).toHaveBeenWarned()
      expect(node.value.isParam()).toBe(true)
      if (node.value.isParam()) {
        expect(node.value.pathParams).toHaveLength(1)
        expect(node.value.pathParams[0]).toMatchObject({
          type: 'path',
          paramName: 'pathMatch',
        })
      }

      // Empty param with prefix - gets default name
      node = tree.insertParsedPath('/foo/:()', 'test2.vue')
      expect(
        'Invalid parameter in path "/foo/:()": parameter name cannot be empty'
      ).toHaveBeenWarned()
      expect(node.value.isParam()).toBe(true)
      if (node.value.isParam()) {
        expect(node.value.pathParams).toHaveLength(1)
        expect(node.value.pathParams[0]).toMatchObject({
          type: 'path',
          paramName: 'pathMatch',
        })
      }

      // Mixed: valid param, empty param, valid param - empty gets default name
      node = tree.insertParsedPath('/:a/:()/:b', 'test3.vue')
      expect(
        'Invalid parameter in path "/:a/:()/:b": parameter name cannot be empty'
      ).toHaveBeenWarned()
      expect(node.value.isParam()).toBe(true)
      if (node.value.isParam()) {
        expect(node.value.pathParams).toHaveLength(3)
        expect(node.value.pathParams[0]).toMatchObject({ paramName: 'a' })
        expect(node.value.pathParams[1]).toMatchObject({
          type: 'path',
          paramName: 'pathMatch',
        })
        expect(node.value.pathParams[2]).toMatchObject({ paramName: 'b' })
      }
    })
  })
})

describe('createRouteTree', () => {
  it('resolves the options', () => {
    const tree = createRouteTree({
      pathParser: { dotNesting: false },
      getRouteName: node => node.value.rawSegment.toUpperCase(),
    })
    const node = tree.insert('a.b', 'a.b.vue')
    expect(node.fullPath).toBe('/a.b')
    expect(node.name).toBe('A.B')
  })

  it('clears the tree', () => {
    const tree = createRouteTree()
    tree.insert('users/[id]', 'users/[id].vue')
    tree.clear()
    expect(tree.children.size).toBe(0)
    expect(tree.insert('users/[id]', 'users/[id].vue').fullPath).toBe(
      '/users/:id'
    )
  })
  describe('removeChild', () => {
    it.each([
      ['users', 'users@aside', 'users.vue'],
      ['users@aside', 'users', 'users.vue'],
      ['users/_parent', 'users/_parent@aside', 'users/_parent.vue'],
    ])('removes both %s and %s for one file', (first, second, filePath) => {
      const tree = createRouteTree()
      const node = tree.insert(first, filePath)
      tree.insert('users@sidebar', 'users@sidebar.vue')
      tree.insert(second, filePath)
      node.setCustomRouteBlock(filePath, { meta: { shared: true } })
      node.setCustomRouteBlock('users@sidebar.vue', { meta: { sidebar: true } })
      node.setDefinePageImport(filePath, true)
      expect(node.components).toEqual({
        default: filePath,
        aside: filePath,
        sidebar: 'users@sidebar.vue',
      })

      tree.removeChild(filePath)

      expect(tree.getChild(filePath)).toBeUndefined()
      expect(node.components).toEqual({ sidebar: 'users@sidebar.vue' })
      expect(node._parentViews.size).toBe(0)
      expect(node.name).toBe('/users')
      expect(node.meta).toEqual({ sidebar: true })
      expect(node.needsDefinePageImport).toBe(false)
    })

    it('keeps the other views and extendRoute edits when removing a named view', () => {
      const tree = createRouteTree()
      const node = tree.insert('index', 'index.vue')
      tree.insert('index@sidebar', 'index@sidebar.vue')
      node.setCustomRouteBlock('index.vue', {
        meta: { title: 'Home' },
        alias: ['/home'],
        props: false,
      })
      node.setCustomRouteBlock('index@sidebar.vue', {
        meta: { sidebar: true },
        alias: ['/panel'],
        path: '/panel/:id',
        name: 'panel',
        props: true,
        params: { query: { tab: {} } },
      })
      node.setDefinePageImport('index.vue', true)
      node.setDefinePageImport('index@sidebar.vue', true)
      node.value.addEditOverride({ meta: { requiresAuth: true } })
      node.value.setEditOverride('alias', ['/start'])
      expect(node.params.map(p => p.paramName)).toEqual(['id', 'tab'])
      expect(node.props).toEqual({ default: false, sidebar: true })

      tree.removeChild('index@sidebar.vue')

      expect(node.components).toEqual({ default: 'index.vue' })
      expect(node.value.overrides).toEqual({
        meta: { title: 'Home', requiresAuth: true },
        alias: ['/home', '/start'],
        props: false,
      })
      expect(node.params).toEqual([])
      expect(node.props).toEqual({ default: false })
      expect(node.fileNeedsDefinePageImport('index@sidebar.vue')).toBe(false)
      expect(node.needsDefinePageImport).toBe(true)
    })

    it('keeps edits to path params when removing another view', () => {
      const tree = createRouteTree()
      const node = tree.insert('users/[id]', 'users/[id].vue')
      tree.insert('users/[id]@aside', 'users/[id]@aside.vue')
      node.setCustomRouteBlock('users/[id]@aside.vue', {
        params: { query: { tab: {} } },
      })
      const route = new EditableTreeNode(node)
      const id = route.params[0]!
      id.paramName = 'userId'
      id.parser = 'int'
      id.re = '\\d+'

      tree.removeChild('users/[id]@aside.vue')

      expect(node.queryParams).toEqual([])
      const edited = route.params[0]!
      expect(edited.parser).toBe('int')
      expect(edited.re).toBe('\\d+')
      expect(edited.paramName).toBe('userId')
    })

    it('makes a route matchable after renaming _parent.vue to a sibling file', () => {
      const tree = createRouteTree()
      const node = tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/index', 'users/index.vue')
      node.setCustomRouteBlock('users/_parent.vue', { meta: { layout: true } })
      expect(node.name).toBe(false)

      tree.removeChild('users/_parent.vue')
      const users = tree.insert('users', 'users.vue')

      expect(users).toBe(node)
      expect(users.name).toBe('/users')
      expect(users.isMatchable()).toBe(true)
      expect(users.meta).toEqual({})
    })

    it('keeps the parent anonymous until the last _parent view is removed', () => {
      const tree = createRouteTree()
      const node = tree.insert('users/_parent', 'users/_parent.vue')
      tree.insert('users/_parent@sidebar', 'users/_parent@sidebar.vue')
      tree.insert('users/index', 'users/index.vue')
      node.setCustomRouteBlock('users/_parent.vue', { meta: { layout: true } })
      node.setCustomRouteBlock('users/_parent@sidebar.vue', {
        meta: { sidebar: true },
      })

      tree.removeChild('users/_parent.vue')
      expect(node.name).toBe(false)
      expect(node.meta).toEqual({ sidebar: true })

      tree.removeChild('users/_parent@sidebar.vue')
      expect(node.name).toBe('/users')
      expect(node.meta).toEqual({})
    })

    it('drops the overrides of a file replaced by _parent in the same view', () => {
      const tree = createRouteTree()
      const node = tree.insert('nested', 'nested.vue')
      node.setCustomRouteBlock('nested.vue', { name: 'Nested' })
      tree.insert('nested/_parent', 'nested/_parent.vue')
      node.setCustomRouteBlock('nested/_parent.vue', { meta: { layout: true } })

      tree.removeChild('nested.vue')

      expect(node.components).toEqual({ default: 'nested/_parent.vue' })
      expect(node.name).toBe(false)
      expect(node.meta).toEqual({ layout: true })
    })
  })

  describe('props', () => {
    it('reads the props of the file of each view', () => {
      const tree = createRouteTree()
      const node = tree.insert('users', 'users.vue')
      tree.insert('users@aside', 'users@aside.vue')
      node.setCustomRouteBlock('users.vue', { props: true })
      expect(node.props).toEqual({ default: true })
    })

    it('returns the params of the route and its children as prop names', () => {
      const tree = createRouteTree()
      tree.insert('[org]', '[org].vue').setCustomRouteBlock('[org].vue', {
        props: true,
      })
      tree.insert('[org]/[repo]', '[org]/[repo].vue')
      tree.insert('[org]@aside', '[org]@aside.vue')
      expect(tree.getPropParamNames('[org].vue')).toEqual(['org', 'repo'])
      expect(tree.getPropParamNames('[org]@aside.vue')).toEqual([])
      expect(tree.getPropParamNames('[org]/[repo].vue')).toEqual([])
    })

    it('ignores Object.prototype keys as view names', () => {
      const tree = createRouteTree()
      tree.insert('[id]@constructor', '[id]@constructor.vue')
      expect(tree.getPropParamNames('[id]@constructor.vue')).toEqual([])
    })
  })
})
