import { describe, expect, it } from 'vitest'
import {
  compileFilePathMatcher,
  compileHashMatcher,
  compileQueryMatcher,
  compileStringPathMatcher,
  compileTreeNodeMatcher,
} from './compilePathMatcher'
import { EditableTreeNode } from '../core/extendRoutes'
import { createRouteTree } from '../core/tree'
import { comparePathScore } from '../../experimental/route-resolver/matchers/path-score'
import { mockWarn } from '../../tests/vitest-mock-warn'

mockWarn()

describe('compileFilePathMatcher', () => {
  it('compiles params with a native parser', () => {
    expect(compileFilePathMatcher('users/[id=int]/[[tab]]')).toMatchObject({
      code: expect.stringContaining('id: [PARAM_PARSER_INT]'),
      imports: ['MatcherPatternPathDynamic', 'PARAM_PARSER_INT'],
      params: [
        { name: 'id', optional: false, repeatable: false },
        { name: 'tab', optional: true, repeatable: false },
      ],
    })
  })

  it('accepts a leading slash', () => {
    expect(compileFilePathMatcher('/users/[id]')).toEqual(
      compileFilePathMatcher('users/[id]')
    )
  })

  it('ignores groups, index, and dot nesting', () => {
    expect(compileFilePathMatcher('(admin)/users.list/index').code).toBe(
      compileStringPathMatcher('/users/list').code
    )
  })

  it('compiles repeatable and splat params', () => {
    expect(compileFilePathMatcher('docs/[[slugs]]+').code).toBe(
      compileStringPathMatcher('/docs/:slugs*').code
    )
    expect(compileFilePathMatcher('[...path]').code).toBe(
      compileStringPathMatcher('/:path(.*)').code
    )
  })

  it('warns about custom parsers without the paramParsers option', () => {
    const { code, imports, paramParsers } =
      compileFilePathMatcher('users/[id=date]')
    expect('VUE_ROUTER_B0031').toHaveBeenWarnedTimes(1)
    expect(code).toContain('id: [/* no parser */]')
    expect(imports).toEqual(['MatcherPatternPathDynamic'])
    expect(paramParsers).toEqual([])
  })

  it('compiles custom parsers', () => {
    const { code, imports, paramParsers } = compileFilePathMatcher(
      'users/[id=my-date]/[[to=my-date]]/[n=int]',
      {
        paramParsers: new Map([
          ['my-date', { filePath: '/app/params/my-date.ts' }],
        ]),
      }
    )
    expect(code).toContain('id: [_normalized_PARAM_PARSER__myDate]')
    expect(code).toContain('to: [_normalized_PARAM_PARSER__myDate,')
    expect(imports).toEqual(['MatcherPatternPathDynamic', 'PARAM_PARSER_INT'])
    expect(paramParsers).toEqual(['my-date'])
  })

  it('lets custom parsers override native ones', () => {
    const { code, paramParsers } = compileFilePathMatcher('users/[id=int]', {
      paramParsers: new Map([['int', { filePath: '/app/params/int.ts' }]]),
    })
    expect(code).toContain('id: [_normalized_PARAM_PARSER__int]')
    expect(paramParsers).toEqual(['int'])
  })

  it('warns about parsers missing in the paramParsers option', () => {
    const { code } = compileFilePathMatcher('users/[id=date]', {
      paramParsers: new Map(),
    })
    expect('VUE_ROUTER_B0019').toHaveBeenWarnedTimes(1)
    expect(code).toContain('id: [/* no parser */]')
  })
})

describe('compileTreeNodeMatcher', () => {
  it('uses the options of the tree', () => {
    const tree = createRouteTree({
      caseSensitive: true,
      trailingSlash: 'always',
    })
    const node = tree.insert('users/[id=int]', 'users/[id=int].vue')
    expect(compileTreeNodeMatcher(node)).toEqual(
      compileFilePathMatcher('users/[id=int]', {
        caseSensitive: true,
        trailingSlash: 'always',
      })
    )
  })
})

describe('compileQueryMatcher', () => {
  it('returns undefined without query params', () => {
    const node = createRouteTree().insert('users', 'users.vue')
    expect(compileQueryMatcher(node)).toBeUndefined()
  })

  it('compiles the query params of the node only', () => {
    const tree = createRouteTree()
    new EditableTreeNode(tree.insert('users', 'users.vue')).addParams({
      query: { tab: {} },
    })
    const node = tree.insert('users/list', 'users/list.vue')
    new EditableTreeNode(node).addParams({
      query: {
        page: { parser: 'int', default: 1 },
        tags: 'my-set',
        from: { parser: 'my-set', format: 'value' },
      },
    })

    const matcher = compileQueryMatcher(node, {
      paramParsers: new Map([
        ['my-set', { filePath: '/app/params/my-set.ts', kind: 'raw' }],
      ]),
    })
    expect(matcher?.code).toContain(
      `new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT, 1)`
    )
    expect(matcher?.code).toContain(
      `new MatcherPatternQueryParam('tags', 'tags', 'array', _normalized_PARAM_PARSER__mySet)`
    )
    // raw parsers force the array format
    expect(matcher?.code).toContain(
      `console.warn('Query param "from" in route "/users/list" uses raw param parser`
    )
    expect(matcher?.code).toContain(
      `new MatcherPatternQueryParam('from', 'from', 'array', _normalized_PARAM_PARSER__mySet)`
    )
    expect(matcher?.code).not.toContain("'tab'")
    expect(matcher?.imports).toEqual([
      'MatcherPatternQueryParam',
      'PARAM_PARSER_INT',
    ])
    expect(matcher?.paramParsers).toEqual(['my-set'])
  })

  it('warns about unknown parsers', () => {
    const node = createRouteTree().insert('users', 'users.vue')
    new EditableTreeNode(node).addParams({ query: { d: 'date' } })
    compileQueryMatcher(node)
    expect('VUE_ROUTER_B0031').toHaveBeenWarnedTimes(1)
    compileQueryMatcher(node, { paramParsers: new Map() })
    expect('VUE_ROUTER_B0019').toHaveBeenWarnedTimes(1)
  })

  it('warns about a native parser name in $parsers', () => {
    const node = createRouteTree().insert('users', 'users.vue')
    new EditableTreeNode(node).addParams({ query: { $parsers: ['int'] } })
    compileQueryMatcher(node, { paramParsers: new Map() })
    expect('VUE_ROUTER_B0019').toHaveBeenWarnedTimes(1)
  })
})

describe('compileHashMatcher', () => {
  it('returns undefined without a hash param', () => {
    const node = createRouteTree().insert('users', 'users.vue')
    expect(compileHashMatcher(node)).toBeUndefined()
  })

  it('compiles the hash param', () => {
    const node = createRouteTree().insert('users', 'users.vue')
    new EditableTreeNode(node).addParams({
      hash: { section: { parser: 'section', required: true } },
    })
    expect(
      compileHashMatcher(node, {
        paramParsers: new Map([
          ['section', { filePath: '/app/params/section.ts' }],
        ]),
      })
    ).toEqual({
      code: `new MatcherPatternHashParam('section', _normalized_PARAM_PARSER__section, undefined, true)`,
      imports: ['MatcherPatternHashParam'],
      paramParsers: ['section'],
    })
  })
})

describe('compileStringPathMatcher', () => {
  it('compiles a static path', () => {
    expect(compileStringPathMatcher('/users/list')).toMatchObject({
      code: `new MatcherPatternPathStatic('/users/list', true)`,
      imports: ['MatcherPatternPathStatic'],
      params: [],
    })
  })

  it('compiles params', () => {
    expect(compileStringPathMatcher('/users/:id/:tab?')).toMatchObject({
      imports: ['MatcherPatternPathDynamic'],
      params: [
        { name: 'id', optional: false, repeatable: false },
        { name: 'tab', optional: true, repeatable: false },
      ],
    })
  })

  it('applies the options', () => {
    expect(
      compileStringPathMatcher('/about', {
        caseSensitive: true,
        trailingSlash: 'always',
      }).code
    ).toBe(`new MatcherPatternPathStatic('/about/')`)
  })

  it('throws an error with the path for an invalid custom regexp', () => {
    // the first `)` must be escaped: `/files/:name((a|b\\)c)`
    expect(() => compileStringPathMatcher('/files/:name((a|b)c)')).toThrow(
      '/files/:name((a|b)c)'
    )
    expect('VUE_ROUTER_B0043').toHaveBeenWarned()
  })

  it('takes the parsers of the params of parsersFrom by name', () => {
    const node = createRouteTree().insert(
      'users/[id=int]/[when=my-date]',
      'users/[id=int]/[when=my-date].vue'
    )
    const { code, imports, paramParsers } = compileStringPathMatcher(
      '/people/:when/:id/:other',
      {
        parsersFrom: node,
        paramParsers: new Map([
          ['my-date', { filePath: '/app/params/my-date.ts' }],
        ]),
      }
    )
    expect(code).toContain('when: [_normalized_PARAM_PARSER__myDate]')
    expect(code).toContain('id: [PARAM_PARSER_INT]')
    expect(code).toContain('other: [/* no parser */]')
    expect(imports).toEqual(['MatcherPatternPathDynamic', 'PARAM_PARSER_INT'])
    expect(paramParsers).toEqual(['my-date'])
  })
})

describe('comparePathScore', () => {
  it('sorts paths by priority', () => {
    const ranked = [
      '/users/new',
      '/',
      '/users/:id(\\d+)',
      '/users/:id(\\d+)?',
      '/users/:id',
      '/users/:id?',
      '/:path(.*)*',
    ]
    expect(
      [...ranked]
        .reverse()
        .map(path => ({ path, score: compileStringPathMatcher(path).score }))
        .sort((a, b) => comparePathScore(a.score, b.score))
        .map(({ path }) => path)
    ).toEqual(ranked)
  })
})
