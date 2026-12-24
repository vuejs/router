import { describe, expect, it, vi } from 'vitest'
import { mockWarn } from '../../../__tests__/vitest-mock-warn'
import { createRootTreeNode, type TreeNode } from '../../unplugin/core/tree'
import { ImportsMap } from '../../unplugin/core/utils'
import { resolveOptions } from '../../unplugin/options'
import {
  generateRouteRecordPath,
  generateRouteResolver,
} from '../../unplugin/codegen/generateRouteResolver'
import {
  createDynamicResolver,
  type EXPERIMENTAL_ResolverDynamic,
} from './resolver-dynamic'
import { normalizeRouteRecord } from '../router'
import {
  MatcherPatternPathDynamic,
  MatcherPatternPathStatic,
  type MatcherPatternPath,
} from './matchers/matcher-pattern'
import { MatcherPatternQueryParam } from './matchers/matcher-pattern-query'
import { MatcherPatternHashParam } from './matchers/matcher-pattern-hash'
import { PARAM_PARSER_BOOL, PARAM_PARSER_INT } from './matchers/param-parsers'
import { MatchMiss, miss } from './matchers/errors'
import {
  defineParamParser,
  defineParamParserRaw,
} from './matchers/param-parsers'
import type { MatcherQueryParamsValue } from './matchers/matcher-pattern'
import * as experimental from '../index'
import type { createFixedResolver } from './resolver-fixed'
import { createRouteTree } from '../../unplugin/core/tree'
import { EditableTreeNode } from '../../unplugin/core/extendRoutes'
import { extractDefinePageInfo } from '../../unplugin/core/definePage'
import { createMemoryHistory } from '../../history/memory'
import { generateResolverModule } from '../../unplugin/codegen/generateResolverModule'
import {
  compileHashMatcher,
  compileQueryMatcher,
  compileTreeNodeMatcher,
} from '../../unplugin/codegen/compilePathMatcher'
import {
  generateParamParserDeclarations,
  type ParamParserRegistry,
} from '../../unplugin/codegen/generateParamParsers'

function compilePath(node: TreeNode): MatcherPatternPath {
  const code = generateRouteRecordPath({
    node,
    importsMap: new ImportsMap(),
    paramParsersMap: new Map(),
  })
  // Execute the generated JavaScript as a user's app does, without hand-written regexps.
  return new Function(
    'MatcherPatternPathDynamic',
    'MatcherPatternPathStatic',
    `return ({ ${code} }).path`
  )(MatcherPatternPathDynamic, MatcherPatternPathStatic)
}

function generatePath(
  filePath: string,
  options?: Parameters<typeof resolveOptions>[0]
): MatcherPatternPath {
  const tree = createRootTreeNode(resolveOptions({ ...options }))
  return compilePath(tree.insert(filePath, `${filePath}.vue`))
}

const optionalPaths = [
  '[[a]]/[[b]]',
  '(group)/[[a]]/[[b]]',
  '[[a]]/(group)/[[b]]',
  '[[a]]/[[b]]/(group)/index',
  '(first)/[[a]]/(middle)/[[b]]/(last)/index',
  '[[a]]/[[b]]/index',
]

describe('generated path matchers', () => {
  mockWarn()

  it.each(optionalPaths)(
    'matches and builds the root path with only optional params in %s',
    filePath => {
      const pattern = generatePath(filePath)

      expect(pattern.match('/')).toEqual({ a: null, b: null })
      expect(pattern.match('/x')).toEqual({ a: 'x', b: null })
      expect(pattern.match('/x/')).toBe(null)
      expect(pattern.build({ a: null, b: null })).toBe('/')
      expect(pattern.build({ a: 'x', b: null })).toBe('/x')
    }
  )

  it.each(['[[a]]/required', '[[a]]/[b]', '[[a]]/prefix-[b]'])(
    'does not match the root path with required segments in %s',
    filePath => {
      const pattern = generatePath(filePath)

      expect(pattern.match('/')).toBe(null)
      expect(pattern.match('')).toBe(null)
    }
  )

  it('matches and builds the root path with only optional repeatable params', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    const parent = tree.insert('[[a]]+', '[[a]]+.vue')
    parent.setCustomRouteBlock('[[a]]+.vue', {
      params: { path: { a: { re: '\\d+' } } },
    })
    const node = tree.insert('[[a]]+/[[b]]+', '[[a]]+/[[b]]+.vue')
    node.setCustomRouteBlock('[[a]]+/[[b]]+.vue', {
      params: { path: { b: { re: '[a-z]+' } } },
    })
    const pattern = compilePath(node)

    expect(pattern.match('/')).toEqual({ a: [], b: [] })
    expect(pattern.match('/12/34')).toEqual({ a: ['12', '34'], b: [] })
    expect(pattern.match('/x/y')).toEqual({ a: [], b: ['x', 'y'] })
    expect(pattern.match('/12/34/x/y')).toEqual({
      a: ['12', '34'],
      b: ['x', 'y'],
    })
    expect(pattern.build({ a: [], b: [] })).toBe('/')
    expect(pattern.build({ a: ['12', '34'], b: [] })).toBe('/12/34')
    expect(pattern.build({ a: [], b: ['x', 'y'] })).toBe('/x/y')
    expect(pattern.build({ a: ['12', '34'], b: ['x', 'y'] })).toBe('/12/34/x/y')
    expect(pattern.match('/12/x/34')).toBe(null)
    expect(pattern.match('/12/34/x/y/')).toBe(null)
  })

  it.each(optionalPaths)(
    'matches and builds optional custom regexps in %s',
    filePath => {
      const tree = createRootTreeNode(resolveOptions({}))
      const aPath = filePath.slice(
        0,
        filePath.indexOf('[[a]]') + '[[a]]'.length
      )
      const aNode = tree.insert(aPath, `${aPath}.vue`)
      aNode.setCustomRouteBlock(`${aPath}.vue`, {
        params: { path: { a: { re: '\\d+' } } },
      })
      const bPath = filePath.slice(
        0,
        filePath.indexOf('[[b]]') + '[[b]]'.length
      )
      const bNode = tree.insert(bPath, `${bPath}.vue`)
      bNode.setCustomRouteBlock(`${bPath}.vue`, {
        params: { path: { b: { re: '(?:en|fr)' } } },
      })
      const file = `${filePath}.vue`
      const node = tree.insert(filePath, file)
      const pattern = compilePath(node)

      expect(pattern.match('/')).toEqual({ a: null, b: null })
      expect(pattern.match('/42')).toEqual({ a: '42', b: null })
      expect(pattern.match('/en')).toEqual({ a: null, b: 'en' })
      expect(pattern.match('/42/fr')).toEqual({ a: '42', b: 'fr' })
      expect(pattern.build({ a: null, b: null })).toBe('/')
      expect(pattern.build({ a: '42', b: null })).toBe('/42')
      expect(pattern.build({ a: null, b: 'en' })).toBe('/en')
      expect(pattern.build({ a: '42', b: 'fr' })).toBe('/42/fr')
      expect(pattern.match('/x')).toBe(null)
      expect(pattern.match('/42/de')).toBe(null)
      expect(pattern.match('/42/')).toBe(null)
    }
  )

  it('matches and builds optional repeatable custom regexps', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    const parent = tree.insert('[[a]]+', '[[a]]+.vue')
    parent.setCustomRouteBlock('[[a]]+.vue', {
      params: { path: { a: { re: '\\d+' } } },
    })
    const node = tree.insert('[[a]]+/[[b]]', '[[a]]+/[[b]].vue')
    node.setCustomRouteBlock('[[a]]+/[[b]].vue', {
      params: { path: { b: { re: '(?:en|fr)' } } },
    })
    const pattern = compilePath(node)

    expect(pattern.match('/')).toEqual({ a: [], b: null })
    expect(pattern.match('/12/34')).toEqual({ a: ['12', '34'], b: null })
    expect(pattern.match('/fr')).toEqual({ a: [], b: 'fr' })
    expect(pattern.match('/12/34/en')).toEqual({ a: ['12', '34'], b: 'en' })
    expect(pattern.build({ a: [], b: null })).toBe('/')
    expect(pattern.build({ a: [], b: 'fr' })).toBe('/fr')
    expect(pattern.build({ a: ['12', '34'], b: 'en' })).toBe('/12/34/en')
    expect(pattern.match('/12/x/en')).toBe(null)
    expect(pattern.match('/12/34/de')).toBe(null)
    expect(pattern.match('/12/34/')).toBe(null)
  })

  it('encodes static paths', () => {
    const pattern = generatePath('café/my page')

    expect(pattern.match('/caf%C3%A9/my%20page')).toEqual({})
    expect(pattern.build({})).toBe('/caf%C3%A9/my%20page')
    expect(pattern.match('/café/my page')).toBe(null)
  })

  it('single param', () => {
    const pattern = generatePath('teams/[teamId]/b')

    expect(pattern.match('/teams/123/b')).toEqual({
      teamId: '123',
    })
    expect(pattern.match('/teams/abc/b')).toEqual({
      teamId: 'abc',
    })
    expect(pattern.match('/teams/123/c')).toBe(null)
    expect(pattern.match('/teams/123/b/c')).toBe(null)
    expect(pattern.match('/teams')).toBe(null)
    expect(pattern.match('/teams/')).toBe(null)
  })

  it('decodes single param', () => {
    const pattern = generatePath('teams/[teamId]')
    expect(pattern.match('/teams/a%20b')).toEqual({ teamId: 'a b' })
    expect(pattern.build({ teamId: 'a b' })).toBe('/teams/a%20b')
  })

  it('optional param', () => {
    const pattern = generatePath('teams/[[teamId]]/b')

    expect(pattern.match('/teams/b')).toEqual({ teamId: null })
    expect(pattern.match('/teams/123/b')).toEqual({ teamId: '123' })
    expect(pattern.match('/teams/123/c')).toBe(null)
    expect(pattern.match('/teams/123/b/c')).toBe(null)
    expect(pattern.match('/teams//b')).toBe(null)
    expect(pattern.build({ teamId: '123' })).toBe('/teams/123/b')
    expect(pattern.build({ teamId: null })).toBe('/teams/b')
    expect(pattern.build({ teamId: '' })).toBe('/teams/b')
    expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(1)
  })

  it('optional param in the end', () => {
    const pattern = generatePath('teams/[[teamId]]')

    expect(pattern.match('/teams')).toEqual({ teamId: null })
    expect(pattern.match('/teams/')).toBe(null)
    expect(pattern.match('/teams/123')).toEqual({ teamId: '123' })
    expect(pattern.match('/teams/123/c')).toBe(null)
    expect(pattern.match('/teams//b')).toBe(null)
    expect(pattern.build({ teamId: '123' })).toBe('/teams/123')
    expect(pattern.build({ teamId: null })).toBe('/teams')
    expect(pattern.build({ teamId: '' })).toBe('/teams')
    expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(1)
  })

  it('repeatable param', () => {
    const pattern = generatePath('teams/[teamId]+/b')

    expect(pattern.match('/teams/123/b')).toEqual({ teamId: ['123'] })
    expect(pattern.match('/teams/123/456/b')).toEqual({
      teamId: ['123', '456'],
    })
    expect(pattern.match('/teams/123/c')).toBe(null)
    expect(pattern.match('/teams/123/b/c')).toBe(null)
    expect(pattern.build({ teamId: ['123'] })).toBe('/teams/123/b')
    expect(pattern.build({ teamId: ['123', '456'] })).toBe('/teams/123/456/b')
  })

  it('repeatable param in the end', () => {
    const pattern = generatePath('teams/[teamId]+')

    expect(pattern.match('/teams/123')).toEqual({ teamId: ['123'] })
    expect(pattern.match('/teams/123/456')).toEqual({ teamId: ['123', '456'] })
    expect(pattern.match('/teams')).toBe(null)
    expect(pattern.match('/teams/')).toBe(null)
    expect(pattern.match('/teams/123/')).toBe(null)
    expect(pattern.build({ teamId: ['123'] })).toBe('/teams/123')
    expect(pattern.build({ teamId: ['123', '456'] })).toBe('/teams/123/456')
    expect(() => pattern.build({ teamId: [] })).toThrow(MatchMiss)
    expect('VUE_ROUTER_R0124').toHaveBeenWarnedTimes(1)
  })

  it('splat params with prefix', () => {
    const pattern = generatePath('teams/[...pathMatch]')
    expect(pattern.match('/teams/')).toEqual({ pathMatch: '' })
    expect(pattern.match('/teams/123/b')).toEqual({ pathMatch: '123/b' })
    expect(pattern.match('/teams')).toBe(null)
    expect(pattern.match('/teamso/123/c')).toBe(null)

    expect(pattern.build({ pathMatch: null })).toBe('/teams/')
    expect(pattern.build({ pathMatch: '' })).toBe('/teams/')
    expect(pattern.build({ pathMatch: '124' })).toBe('/teams/124')
    expect(pattern.build({ pathMatch: '124/b' })).toBe('/teams/124/b')
  })

  it('splat param without prefix', () => {
    const pattern = generatePath('[...pathMatch]')
    expect(pattern.match('/')).toEqual({ pathMatch: '' })
    expect(pattern.match('/123/b')).toEqual({ pathMatch: '123/b' })
    expect(pattern.match('/anything/goes/here')).toEqual({
      pathMatch: 'anything/goes/here',
    })

    expect(pattern.build({ pathMatch: null })).toBe('/')
    expect(pattern.build({ pathMatch: '' })).toBe('/')
    expect(pattern.build({ pathMatch: '124' })).toBe('/124')
    expect(pattern.build({ pathMatch: '124/b' })).toBe('/124/b')
  })

  it('splat param in a sub segment keeps slashes', () => {
    const start = generatePath('prefix-[...path]')
    expect(start.build({ path: 'a/b' })).toBe('/prefix-a/b')
    expect(start.match('/prefix-a/b')).toEqual({ path: 'a/b' })

    const end = generatePath('docs/[...path]-end')
    expect(end.build({ path: 'a/b' })).toBe('/docs/a/b-end')
    expect(end.match('/docs/a/b-end')).toEqual({ path: 'a/b' })
  })

  it('regular param in a sub segment encodes slashes', () => {
    const pattern = generatePath('prefix-[id]')
    expect(pattern.build({ id: 'a/b' })).toBe('/prefix-a%2Fb')
    expect(pattern.match('/prefix-a%2Fb')).toEqual({ id: 'a/b' })
    expect(pattern.match('/prefix-a/b')).toBe(null)
  })

  it('repeatable optional param', () => {
    const pattern = generatePath('teams/[[teamId]]+/b')

    expect(pattern.match('/teams/123/b')).toEqual({ teamId: ['123'] })
    expect(pattern.match('/teams/123/456/b')).toEqual({
      teamId: ['123', '456'],
    })
    expect(pattern.match('/teams/b')).toEqual({ teamId: [] })

    expect(pattern.match('/teams/123/c')).toBe(null)
    expect(pattern.match('/teams/123/b/c')).toBe(null)

    expect(pattern.build({ teamId: ['123'] })).toBe('/teams/123/b')
    expect(pattern.build({ teamId: ['123', '456'] })).toBe('/teams/123/456/b')
    expect(pattern.build({ teamId: [] })).toBe('/teams/b')
  })

  it('works with empty values for repeatable optional param', () => {
    const pattern = generatePath('teams/[[teamId]]+/b')

    expect(pattern.build({ teamId: '' })).toBe('/teams/b')
    expect(pattern.build({ teamId: null })).toBe('/teams/b')
    expect(pattern.build({ teamId: undefined })).toBe('/teams/b')
    expect(pattern.build({})).toBe('/teams/b')
    expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(2)
  })

  it('multiple params', () => {
    const pattern = generatePath('teams/[teamId]/[otherId]')

    expect(pattern.match('/teams/123/456')).toEqual({
      teamId: '123',
      otherId: '456',
    })
    expect(pattern.match('/teams/123')).toBe(null)
    expect(pattern.match('/teams/123/456/c')).toBe(null)
    expect(pattern.match('/teams/')).toBe(null)
    expect(pattern.build({ teamId: '123', otherId: '456' })).toBe(
      '/teams/123/456'
    )
  })

  it('sub segments (params + static)', () => {
    const pattern = generatePath('teams/[teamId]-b-[otherId]')

    expect(pattern.match('/teams/123-b-456')).toEqual({
      teamId: '123',
      otherId: '456',
    })
    expect(pattern.match('/teams/123-b')).toBe(null)
    expect(pattern.match('/teams/123-b-456/c')).toBe(null)
    expect(pattern.match('/teams/')).toBe(null)
    expect(pattern.build({ teamId: '123', otherId: '456' })).toBe(
      '/teams/123-b-456'
    )
  })

  it('matches and builds repeatable params in dot-separated paths', () => {
    const pattern = generatePath('set.[ids]+.other')

    expect(pattern.match('/set/123/other')).toEqual({ ids: ['123'] })
    expect(pattern.match('/set/123/456/other')).toEqual({ ids: ['123', '456'] })
    expect(pattern.build({ ids: ['123'] })).toBe('/set/123/other')
    expect(pattern.build({ ids: ['123', '456'] })).toBe('/set/123/456/other')
  })

  it('matches and builds multiple repeatable params in dot-separated paths', () => {
    const pattern = generatePath('before.[ids]+.middle.[other]+.after')

    expect(pattern.match('/before/a/middle/c/after')).toEqual({
      ids: ['a'],
      other: ['c'],
    })
    expect(pattern.match('/before/a/b/middle/c/d/after')).toEqual({
      ids: ['a', 'b'],
      other: ['c', 'd'],
    })
    expect(pattern.build({ ids: ['a', 'b'], other: ['c', 'd'] })).toBe(
      '/before/a/b/middle/c/d/after'
    )
  })

  it('omits route groups from matched and built paths', () => {
    const pattern = generatePath('(admin)/users/[id]')

    expect(pattern.match('/users/42')).toEqual({ id: '42' })
    expect(pattern.build({ id: '42' })).toBe('/users/42')
    expect(pattern.match('/admin/users/42')).toBe(null)
  })

  it('uses custom regexps to reject invalid params', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    const node = tree.insert('orgs/[org]', 'orgs/[org].vue')
    node.setCustomRouteBlock('orgs/[org].vue', {
      params: { path: { org: { re: '@\\w+' } } },
    })
    const pattern = compilePath(node)

    expect(pattern.match('/orgs/@vue')).toEqual({ org: '@vue' })
    expect(pattern.build({ org: '@vue' })).toBe('/orgs/@vue')
    expect(pattern.match('/orgs/vue')).toBe(null)
  })

  describe('slash in a custom regexp', () => {
    const path = '/compare/:range(\\w+/\\w+)'

    it.each([
      [
        'a path override',
        (tree: TreeNode) => {
          const node = tree.insert('compare', 'compare.vue')
          node.setCustomRouteBlock('compare.vue', { path })
          return node
        },
      ],
      [
        'an inserted route',
        (tree: TreeNode) => tree.insertParsedPath(path, 'compare.vue'),
      ],
    ])('matches %s', (_title, insert) => {
      const pattern = compilePath(
        insert(createRootTreeNode(resolveOptions({})))
      )

      expect(pattern.match('/compare/main/next')).toEqual({
        range: 'main/next',
      })
      expect(pattern.match('/compare/main')).toBe(null)
    })
  })

  describe('trailingSlash and caseSensitive options', () => {
    it('requires a trailing slash on static paths with "always"', () => {
      const pattern = generatePath('users', {
        caseSensitive: true,
        trailingSlash: 'always',
      })

      expect(pattern.match('/users/')).toEqual({})
      expect(pattern.match('/users')).toBe(null)
      expect(pattern.build({})).toBe('/users/')
    })

    it('ignores the trailing slash on static paths with "ignore"', () => {
      const pattern = generatePath('users', {
        caseSensitive: true,
        trailingSlash: 'ignore',
      })

      expect(pattern.match('/users')).toEqual({})
      expect(pattern.match('/users/')).toEqual({})
      expect(pattern.match('/users//')).toBe(null)
      expect(pattern.match('/Users/')).toBe(null)
      expect(pattern.build({})).toBe('/users')
    })

    it('ignores case and trailing slash together', () => {
      const pattern = generatePath('Users', {
        caseSensitive: false,
        trailingSlash: 'ignore',
      })

      expect(pattern.match('/users')).toEqual({})
      expect(pattern.match('/USERS/')).toEqual({})
      expect(pattern.match('/users//')).toBe(null)
      expect(pattern.build({})).toBe('/Users')
    })
  })
})

describe('compiled matchers', () => {
  // the parser files of the registry
  const parserModules: Record<string, unknown> = {
    '/app/params/my-int.ts': defineParamParser({ get: Number, set: String }),
    '/app/params/my-set.ts': defineParamParserRaw({
      get: (value: MatcherQueryParamsValue) =>
        new Set(Array.isArray(value) ? value : []),
      set: (value: Set<string>) => Array.from(value),
    }),
    '/app/params/search.ts': experimental.defineQueryParser({
      get: query => ({ q: query.q?.[0] ?? '' }),
      set: ({ q }: { q?: string }) => ({ q: q || undefined }),
    }),
  }
  const paramParsers: ParamParserRegistry = new Map([
    ['my-int', { filePath: '/app/params/my-int.ts' }],
    ['my-set', { filePath: '/app/params/my-set.ts', kind: 'raw' }],
    ['search', { filePath: '/app/params/search.ts', kind: 'query' }],
  ])

  /**
   * Compiles the matchers of a node and evaluates them in a resolver with a
   * single `user` record.
   */
  function createResolver(node: TreeNode) {
    const path = compileTreeNodeMatcher(node, { paramParsers })
    const query = compileQueryMatcher(node, { paramParsers })
    const hash = compileHashMatcher(node, { paramParsers })
    const declarations = generateParamParserDeclarations(paramParsers, [
      ...path.paramParsers,
      ...(query?.paramParsers ?? []),
      ...(hash?.paramParsers ?? []),
    ])

    // only bind what the results ask to import
    const scope: Record<string, unknown> = {}
    for (const name of [
      'createFixedResolver',
      'normalizeRouteRecord',
      ...path.imports,
      ...(query?.imports ?? []),
      ...(hash?.imports ?? []),
    ]) {
      scope[name] = experimental[name as keyof typeof experimental]
    }
    for (const { from, name, as } of declarations.imports) {
      scope[as] =
        from === 'vue-router/experimental'
          ? experimental[name as keyof typeof experimental]
          : parserModules[from]
    }
    return new Function(
      ...Object.keys(scope),
      `${declarations.code}
return createFixedResolver([
  normalizeRouteRecord({
    name: 'user',
    path: ${path.code},
    query: ${query?.code},
    hash: ${hash?.code},
    components: {},
  }),
])`
    )(...Object.values(scope)) as ReturnType<typeof createFixedResolver>
  }

  it('creates a resolver like a framework with its own route tree', () => {
    const tree = createRouteTree()
    const node = tree.insert('users/[id=my-int]', '/app/pages/users/[id].vue')
    new EditableTreeNode(node).addParams({
      query: { page: { parser: 'int', default: 1 }, tags: 'my-set' },
      hash: { section: 'my-int' },
    })

    const resolver = createResolver(node)
    const route = resolver.resolve('/users/42?tags=a&tags=b#3')
    expect(route.name).toBe('user')
    expect(route.params).toEqual({
      id: 42,
      page: 1,
      tags: new Set(['a', 'b']),
      section: 3,
    })
    expect(
      resolver.resolve({
        name: 'user',
        params: { id: 7, page: 2, tags: new Set(['x']), section: 1 },
      }).fullPath
    ).toBe('/users/7?page=2&tags=x#1')
  })

  it('compiles the query parsers added with addParams()', () => {
    const tree = createRouteTree()
    const node = tree.insert('users/[id=my-int]', '/app/pages/users/[id].vue')
    new EditableTreeNode(node).addParams({
      query: { $parsers: ['search'], page: 'int' },
    })

    const resolver = createResolver(node)
    expect(resolver.resolve('/users/42?q=vue&page=2').params).toEqual({
      id: 42,
      q: 'vue',
      page: 2,
    })
    expect(
      resolver.resolve({ name: 'user', params: { id: 7, q: 'x', page: 1 } })
        .fullPath
    ).toBe('/users/7?q=x&page=1')
  })

  it('ignores query parsers used as the parser of a param', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tree = createRouteTree()
    const node = tree.insert('users/[id=search]', '/app/pages/users/[id].vue')
    new EditableTreeNode(node).addParams({
      query: { q: 'search' },
      hash: { section: 'search' },
    })

    const resolver = createResolver(node)
    expect(resolver.resolve('/users/42?q=vue#top').params).toEqual({
      id: '42',
      q: 'vue',
      section: 'top',
    })
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Parameter parser "search" not found')
    )
    warn.mockRestore()
  })

  it('applies the definePage() params of a page file', () => {
    const filePath = '/app/pages/users/[id].vue'
    const code = `<script setup lang="ts">
definePage({
  params: {
    query: { page: { parser: 'int', default: () => 1 }, tags: 'my-set' },
    hash: { section: 'my-int' },
  },
})
</script>`
    const tree = createRouteTree()
    const node = tree.insert('users/[id=my-int]', filePath)
    node.setCustomRouteBlock(filePath, extractDefinePageInfo(code, filePath))

    const resolver = createResolver(node)
    expect(resolver.resolve('/users/42?tags=a#3').params).toEqual({
      id: 42,
      page: 1,
      tags: new Set(['a']),
      section: 3,
    })
  })
})

describe('generated resolver module', () => {
  interface HotContext {
    data: Record<string, unknown>
    accept(
      callback: (mod: { resolver: EXPERIMENTAL_ResolverDynamic }) => void
    ): void
    invalidate(message: string): void
  }

  /**
   * Evaluates a generated resolver module like Vite does.
   */
  function loadModule(code: string, hot: HotContext) {
    const body = code
      .replace(/^import .*$/gm, '')
      .replaceAll('import.meta.hot', '__hot')
      .replaceAll('export ', '')
    return new Function(
      '__hot',
      ...Object.keys(experimental),
      `${body}\nreturn resolver`
    )(hot, ...Object.values(experimental)) as EXPERIMENTAL_ResolverDynamic
  }

  it('keeps the routes added at runtime on hot updates', () => {
    const tree = createRouteTree()
    tree.insert('about', '/pages/about.vue')
    const code = generateResolverModule(tree, { resolver: 'dynamic' })
    const router = {
      currentRoute: { value: { path: '/', query: {}, hash: '' } },
      _hmrReplaceResolver: vi.fn(),
      replace: vi.fn(),
    }
    let accept!: Parameters<HotContext['accept']>[0]
    const data = { router }
    const resolver = loadModule(code, {
      data,
      accept: cb => (accept = cb),
      invalidate() {},
    })
    const about = resolver.getRoute('/about')!
    const alias = resolver.addRoute({
      name: about.name,
      path: '/about-alias',
      components: {},
      aliasOf: about,
    })
    const child = resolver.addRoute({
      name: 'about-child',
      path: '/about-child',
      components: {},
      parent: about,
    })

    // Vite evaluates the new module and calls the old module's accept callback
    const newResolver = loadModule(code, {
      data,
      accept() {},
      invalidate() {},
    })
    accept({ resolver: newResolver })

    expect(router._hmrReplaceResolver).toHaveBeenCalledWith(newResolver)
    expect(newResolver.resolve('/about-child').name).toBe('about-child')
    expect(newResolver.resolve('/about-alias').name).toBe('/about')
    expect(child.parent).toBe(newResolver.getRoute('/about'))
    expect(alias.aliasOf).toBe(newResolver.getRoute('/about'))
    // removeRoute() also removes the records whose parent or aliasOf chain
    // includes it
    newResolver.removeRoute('/about')
    expect(newResolver.getRoutes()).not.toContain(alias)
    expect(newResolver.getRoutes()).not.toContain(child)
  })
})

describe('generated dynamic resolver', () => {
  it('matches added string paths like the generated ones', () => {
    const options = resolveOptions({
      caseSensitive: true,
      trailingSlash: 'always',
      resolver: 'dynamic',
    })
    const tree = createRootTreeNode(options)
    tree.insert('users/[id]', 'users/[id].vue')
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const resolver = new Function(
      'createDynamicResolver',
      'normalizeRouteRecord',
      'MatcherPatternPathDynamic',
      'MatcherPatternPathStatic',
      code
    )(
      createDynamicResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic
    ) as ReturnType<typeof createDynamicResolver>

    resolver.addRoute({ name: 'new-user', path: '/users/new', components: {} })

    expect(resolver.resolve('/users/1/').name).toBe('/users/[id]')
    expect(resolver.resolve('/users/new/').name).toBe('new-user')
    expect(resolver.resolve('/users/new').name).not.toBe('new-user')
    expect(resolver.resolve('/Users/new/').name).not.toBe('new-user')
  })

  // https://github.com/vuejs/router/issues/3018
  it.each([
    ['(app)/_parent.vue', '(landing)/_parent.vue'],
    ['(app).vue', '(landing).vue'],
  ])(
    'matches the group index page before a sibling group layout (%s, %s)',
    (appLayout, landingLayout) => {
      const options = resolveOptions({ resolver: 'dynamic' })
      const tree = createRootTreeNode(options)
      for (const file of [
        appLayout,
        '(app)/home.vue',
        landingLayout,
        '(landing)/index.vue',
      ]) {
        tree.insert(file.slice(0, -4), file)
      }
      const code = generateRouteResolver(
        tree,
        options,
        new ImportsMap(),
        new Map()
      ).replace('export const resolver =', 'return')
      const resolver = new Function(
        'createDynamicResolver',
        'normalizeRouteRecord',
        'MatcherPatternPathDynamic',
        'MatcherPatternPathStatic',
        code
      )(
        createDynamicResolver,
        normalizeRouteRecord,
        MatcherPatternPathDynamic,
        MatcherPatternPathStatic
      ) as ReturnType<typeof createDynamicResolver>

      expect(resolver.resolve('/').name).toBe('/(landing)/')
      expect(resolver.resolve('/home').name).toBe('/(app)/home')
    }
  )

  it('does not match _parent layouts without pages', () => {
    const options = resolveOptions({ resolver: 'dynamic' })
    const tree = createRootTreeNode(options)
    tree.insert('users', 'users.vue')
    tree.insert('users/a/_parent', 'users/a/_parent.vue')
    tree.insert('users/a/b/_parent', 'users/a/b/_parent.vue')
    tree.insert('users/c', 'users/c.vue')
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const resolver = new Function(
      'createDynamicResolver',
      'normalizeRouteRecord',
      'MatcherPatternPathDynamic',
      'MatcherPatternPathStatic',
      code
    )(
      createDynamicResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic
    ) as ReturnType<typeof createDynamicResolver>

    expect(resolver.resolve('/users/a').matched).toEqual([])
    expect(resolver.resolve('/users/a/b').matched).toEqual([])
    expect(resolver.resolve('/users/c').name).toBe('/users/c')
  })

  it('matches the index page of a folder with meta set in beforeWriteFiles()', () => {
    const options = resolveOptions({ resolver: 'dynamic' })
    const tree = createRootTreeNode(options)
    tree.insert('admin/index', 'admin/index.vue')
    // beforeWriteFiles(root)
    const admin = [...new EditableTreeNode(tree).traverseDFS()].find(
      route => route.fullPath === '/admin'
    )!
    admin.addToMeta({ requiresAuth: true })
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const resolver = new Function(
      'createDynamicResolver',
      'normalizeRouteRecord',
      'MatcherPatternPathDynamic',
      'MatcherPatternPathStatic',
      code
    )(
      createDynamicResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic
    ) as ReturnType<typeof createDynamicResolver>

    const route = resolver.resolve('/admin')
    expect(route.name).toBe('/admin/')
    expect(route.matched.map(record => record.meta)).toEqual([
      { requiresAuth: true },
      {},
    ])
  })

  it('keeps the query and hash param parsers of definePage()', () => {
    const options = resolveOptions({ resolver: 'dynamic' })
    const tree = createRootTreeNode(options)
    const node = tree.insert('page', 'page.vue')
    // same params as definePage({ params: { query, hash } })
    node.value.setEditOverride('params', {
      query: { page: { parser: 'int', default: '1' } },
      hash: { section: { parser: 'bool' } },
    })
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const resolver = new Function(
      'createDynamicResolver',
      'normalizeRouteRecord',
      'MatcherPatternPathDynamic',
      'MatcherPatternPathStatic',
      'MatcherPatternQueryParam',
      'MatcherPatternHashParam',
      'PARAM_PARSER_INT',
      'PARAM_PARSER_BOOL',
      code
    )(
      createDynamicResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic,
      MatcherPatternQueryParam,
      MatcherPatternHashParam,
      PARAM_PARSER_INT,
      PARAM_PARSER_BOOL
    ) as ReturnType<typeof createDynamicResolver>

    expect(resolver.resolve('/page?page=2#true').params).toMatchObject({
      page: 2,
      section: true,
    })
    // parsers also apply their defaults without a query string or hash
    expect(resolver.resolve('/page').params).toMatchObject({
      page: 1,
      section: undefined,
    })
  })
})

describe('generated aliases', () => {
  function resolve(tree: TreeNode, path: `/${string}`) {
    const code = generateRouteResolver(
      tree,
      tree.options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const resolver = new Function(
      'createFixedResolver',
      'normalizeRouteRecord',
      'MatcherPatternPathDynamic',
      'MatcherPatternPathStatic',
      'MatcherPatternQueryParam',
      'MatcherPatternHashParam',
      'PARAM_PARSER_INT',
      code
    )(
      experimental.createFixedResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic,
      MatcherPatternQueryParam,
      MatcherPatternHashParam,
      PARAM_PARSER_INT
    ) as ReturnType<typeof createFixedResolver>
    const { matched, params } = resolver.resolve(path)
    return {
      params,
      matched: matched.map(r => r.path.build(params)),
      originals: matched.map(r => (r.aliasOf ?? r).name),
    }
  }

  it('matches the children of an aliased parent', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree
      .insert('users', 'users.vue')
      .setCustomRouteBlock('users.vue', { alias: ['/people'] })
    tree.insert('users/index', 'users/index.vue')
    tree.insert('users/[id=int]', 'users/[id=int].vue')

    expect(resolve(tree, '/people/1')).toEqual({
      params: { id: 1 },
      matched: ['/people', '/people/1'],
      originals: ['/users', '/users/[id=int]'],
    })
    expect(resolve(tree, '/people').matched).toEqual(['/people', '/people'])
  })

  it('resolves relative aliases against the parent path', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree.insert('admin', 'admin.vue')
    tree
      .insert('admin/users', 'admin/users.vue')
      .setCustomRouteBlock('admin/users.vue', { alias: ['people'] })

    expect(resolve(tree, '/admin/people')).toMatchObject({
      matched: ['/admin', '/admin/people'],
      originals: ['/admin', '/admin/users'],
    })
  })

  it('resolves relative aliases of children under an aliased parent', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree
      .insert('users', 'users.vue')
      .setCustomRouteBlock('users.vue', { alias: ['/people'] })
    tree
      .insert('users/[id]', 'users/[id].vue')
      .setCustomRouteBlock('users/[id].vue', { alias: [':id/profile'] })

    expect(resolve(tree, '/people/1/profile')).toEqual({
      params: { id: '1' },
      matched: ['/people', '/people/1/profile'],
      originals: ['/users', '/users/[id]'],
    })
  })

  it('uses the param parsers of the route in its aliases', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree.insert('users', 'users.vue')
    tree
      .insert('users/[id=int]', 'users/[id=int].vue')
      .setCustomRouteBlock('users/[id=int].vue', {
        alias: ['/people/:id', ':id/profile', '/members/:id(\\d+)'],
      })
    tree.insert('users/[id=int]/posts', 'users/[id=int]/posts.vue')

    expect(resolve(tree, '/people/1').params).toEqual({ id: 1 })
    expect(resolve(tree, '/users/1/profile').params).toEqual({ id: 1 })
    expect(resolve(tree, '/people/1/posts').params).toEqual({ id: 1 })
    expect(resolve(tree, '/members/1').params).toEqual({ id: 1 })
    expect(resolve(tree, '/members/a').originals).toEqual([])
  })

  it('uses the param parsers changed in extendRoutes in aliases', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    const route = new EditableTreeNode(
      tree.insert('users/[id]', 'users/[id].vue')
    )
    route.addAlias(['/people/:id'])
    route.params[0]!.parser = 'int'

    expect(resolve(tree, '/people/1').params).toEqual({ id: 1 })
  })

  it('keeps the query and hash params in aliases', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree.insert('users', 'users.vue').setCustomRouteBlock('users.vue', {
      alias: ['/people'],
      params: { query: { page: 'int' } },
    })
    tree
      .insert('users/[id]', 'users/[id].vue')
      .setCustomRouteBlock('users/[id].vue', {
        alias: [':id/profile'],
        params: { hash: { section: 'int' } },
      })

    expect(resolve(tree, '/people/1/profile?page=2#3').params).toEqual({
      id: '1',
      page: 2,
      section: 3,
    })
  })
})

describe('generated route props', () => {
  mockWarn()

  function createResolver(
    tree: TreeNode,
    globals: Record<string, unknown> = {}
  ) {
    const options = resolveOptions({ resolver: 'dynamic' })
    const code = generateRouteResolver(
      tree,
      options,
      new ImportsMap(),
      new Map()
    ).replace('export const resolver =', 'return')
    const scope = {
      createDynamicResolver,
      normalizeRouteRecord,
      MatcherPatternPathDynamic,
      MatcherPatternPathStatic,
      _mergeRouteRecordViews: experimental._mergeRouteRecordViews,
      ...globals,
    }
    return new Function(...Object.keys(scope), code)(
      ...Object.values(scope)
    ) as ReturnType<typeof createDynamicResolver>
  }

  it('passes the params as props with <route>{ "props": true }', () => {
    const tree = createRootTreeNode(resolveOptions({ resolver: 'dynamic' }))
    tree
      .insert('users/[id]', 'users/[id].vue')
      .setCustomRouteBlock('users/[id].vue', { props: true })

    expect(createResolver(tree).resolve('/users/1').matched[0]!.props).toEqual({
      default: true,
    })
  })

  it('lets an extendRoute() edit win over a props function of definePage()', () => {
    const tree = createRootTreeNode(resolveOptions({ resolver: 'dynamic' }))
    const node = tree.insert('users/[id]', 'users/[id].vue')
    // definePage({ props: to => to.params })
    node.setDefinePageImport('users/[id].vue', true)
    new EditableTreeNode(node).props = false

    const resolver = createResolver(tree, {
      _definePage_default_0: { props: (to: unknown) => to },
    })

    expect(resolver.resolve('/users/1').matched[0]!.props).toEqual({
      default: false,
    })
  })

  it('warns about a props that is not a boolean', () => {
    const tree = createRootTreeNode(resolveOptions({ resolver: 'dynamic' }))
    tree
      .insert('users', 'users.vue')
      .setCustomRouteBlock('users.vue', { props: { a: 1 } })

    expect(createResolver(tree).resolve('/users').matched[0]!.props).toEqual({})
    expect('VUE_ROUTER_B0038').toHaveBeenWarned()
  })

  it('keeps the props function of definePage() without static props', () => {
    const tree = createRootTreeNode(resolveOptions({ resolver: 'dynamic' }))
    tree
      .insert('users/[id]', 'users/[id].vue')
      .setDefinePageImport('users/[id].vue', true)
    const props = (to: unknown) => to

    const resolver = createResolver(tree, {
      _definePage_default_0: { props },
    })

    expect(resolver.resolve('/users/1').matched[0]!.props).toEqual({
      default: props,
    })
  })
})

describe('generated query parsers', () => {
  mockWarn()

  const parserModules: Record<string, unknown> = {
    '/app/params/search.ts': experimental.defineQueryParser({
      get: query => ({ q: query.q?.[0] ?? '', tags: query.tag ?? [] }),
      set: ({ q, tags }: { q?: string; tags?: string[] }) => ({
        q: q || undefined,
        tag: tags,
      }),
    }),
    '/app/params/token.ts': experimental.defineQueryParser({
      get: query => (query.token ? { token: query.token[0]! } : miss()),
      set: ({ token }: { token: string }) => ({ token }),
    }),
  }
  const paramParsers: ParamParserRegistry = new Map([
    ['search', { filePath: '/app/params/search.ts', kind: 'query' }],
    ['token', { filePath: '/app/params/token.ts', kind: 'query' }],
  ])

  /**
   * Adds a page file whose `definePage()` declares `params`.
   */
  function addPage(tree: TreeNode, path: string, params: string) {
    const filePath = `/app/pages/${path}.vue`
    const code = `<script setup>\ndefinePage({ params: ${params} })\n</script>`
    tree
      .insert(path, filePath)
      .setCustomRouteBlock(filePath, extractDefinePageInfo(code, filePath))
  }

  function createResolver(tree: TreeNode) {
    const importsMap = new ImportsMap()
    const code = generateRouteResolver(
      tree,
      tree.options,
      importsMap,
      paramParsers
    ).replace('export const resolver =', 'return')
    const scope: Record<string, unknown> = {}
    for (const { name, as } of importsMap.getImportList(
      'vue-router/experimental'
    )) {
      scope[as] = experimental[name as keyof typeof experimental]
    }
    for (const [from, mod] of Object.entries(parserModules)) {
      for (const { as } of importsMap.getImportList(from)) scope[as] = mod
    }
    return new Function(...Object.keys(scope), code)(
      ...Object.values(scope)
    ) as ReturnType<
      typeof createFixedResolver<experimental.EXPERIMENTAL_RouteRecordNormalized_Matchable>
    >
  }

  it('merges the params of a parent query parser with the child params', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    addPage(tree, 'search/_parent', `{ query: { $parsers: ['search'] } }`)
    addPage(
      tree,
      'search/index',
      `{ query: { page: { parser: 'int', default: 1 } } }`
    )
    const resolver = createResolver(tree)

    expect(resolver.resolve('/search?q=vue&tag=a&tag=b&page=2')).toMatchObject({
      name: '/search/',
      params: { q: 'vue', tags: ['a', 'b'], page: 2 },
    })
    expect(
      resolver.resolve({
        name: '/search/',
        params: { q: 'vue', tags: ['a'], page: 3 },
      }).fullPath
    ).toBe('/search?q=vue&tag=a&page=3')
  })

  it('does not match the child pages when a parent query parser misses', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    addPage(tree, 'admin/_parent', `{ query: { $parsers: ['token'] } }`)
    addPage(tree, 'admin/index', `{}`)
    tree.insert('[...path]', '/app/pages/[...path].vue')
    const resolver = createResolver(tree)

    expect(resolver.resolve('/admin?token=t').name).toBe('/admin/')
    expect(resolver.resolve('/admin').name).toBe('/[...path]')
  })

  it('keeps the params added to a folder without _parent in beforeWriteFiles()', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    addPage(tree, 'admin/index', `{}`)
    addPage(tree, 'admin/users', `{}`)
    tree.insert('[...path]', '/app/pages/[...path].vue')
    // beforeWriteFiles(root)
    const admin = [...new EditableTreeNode(tree).traverseDFS()].find(
      route => route.fullPath === '/admin'
    )!
    expect(admin.isPassThrough).toBe(true)
    admin.addParams({
      query: { $parsers: ['token'], page: { parser: 'int', default: 1 } },
    })
    const resolver = createResolver(tree)

    expect(resolver.resolve('/admin/users?token=t&page=2')).toMatchObject({
      name: '/admin/users',
      params: { token: 't', page: 2 },
    })
    expect(resolver.resolve('/admin/users').name).toBe('/[...path]')
    expect(
      resolver.resolve({
        name: '/admin/',
        params: { token: 't', page: 3 },
      }).fullPath
    ).toBe('/admin?token=t&page=3')
  })

  it('keeps a link to an index page active across a group with params', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree.insert('admin', '/app/pages/admin.vue')
    tree.insert('admin/(group)/index', '/app/pages/admin/(group)/index.vue')
    tree.insert(
      'admin/(group)/settings',
      '/app/pages/admin/(group)/settings.vue'
    )
    // beforeWriteFiles(root)
    const group = [...new EditableTreeNode(tree).traverseDFS()].find(
      route => route.fullPath === '/admin' && route.isPassThrough
    )!
    group.addParams({ query: { page: { parser: 'int', default: 1 } } })
    const router = experimental.experimental_createRouter({
      history: createMemoryHistory(),
      resolver: createResolver(tree),
    })

    expect(
      experimental._getLinkActiveState(
        router.resolve('/admin'),
        router.resolve('/admin/settings')
      )
    ).toBe(1)
  })

  it('keeps a link to an alias of an index page active across a group with params', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    tree.insert('admin', '/app/pages/admin.vue')
    tree.insert('admin/(group)/index', '/app/pages/admin/(group)/index.vue')
    tree.insert(
      'admin/(group)/settings',
      '/app/pages/admin/(group)/settings.vue'
    )
    // beforeWriteFiles(root)
    const routes = [...new EditableTreeNode(tree).traverseDFS()]
    routes
      .find(route => route.fullPath === '/admin' && !route.isPassThrough)!
      .addAlias(['/a'])
    routes
      .find(route => route.fullPath === '/admin' && route.isPassThrough)!
      .addParams({ query: { page: { parser: 'int', default: 1 } } })
    const router = experimental.experimental_createRouter({
      history: createMemoryHistory(),
      resolver: createResolver(tree),
    })

    expect(
      experimental._getLinkActiveState(
        router.resolve('/a'),
        router.resolve('/a/settings')
      )
    ).toBe(1)
    // a group has no path, also as an alias
    expect(
      router.resolve('/a/settings').matched.map(record => !!record.path)
    ).toEqual([true, false, true])
  })

  it('ignores a list of query parsers outside of $parsers', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    addPage(tree, 'page', `{ query: { bool: ['search'] } }`)

    expect(createResolver(tree).resolve('/page?q=x').params).toEqual({})
    expect('VUE_ROUTER_B0042').toHaveBeenWarned()
  })

  it('matches without query parsers that are not in the registry', () => {
    const tree = createRootTreeNode(resolveOptions({}))
    addPage(tree, 'page', `{ query: { $parsers: ['missing'], page: 'int' } }`)

    expect(createResolver(tree).resolve('/page?page=2').params).toEqual({
      page: 2,
    })
  })
})
