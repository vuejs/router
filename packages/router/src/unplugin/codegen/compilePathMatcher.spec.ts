import { describe, expect, it } from 'vitest'
import {
  compileFilePathMatcher,
  compileStringPathMatcher,
  compileTreeNodeMatcher,
} from './compilePathMatcher'
import { createRouteTree } from '../core/tree'
import { comparePathScore } from '../../experimental/route-resolver/matchers/path-score'
import { mockWarn } from '../../tests/vitest-mock-warn'

describe('compileFilePathMatcher', () => {
  mockWarn()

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

  it('warns about custom parsers', () => {
    const { code, imports } = compileFilePathMatcher('users/[id=date]')
    expect('VUE_ROUTER_B0031').toHaveBeenWarnedTimes(1)
    expect(code).toContain('id: [/* no parser */]')
    expect(imports).toEqual(['MatcherPatternPathDynamic'])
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
