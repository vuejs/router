import { describe, expect, it } from 'vitest'
import {
  compileFilePathMatcher,
  compileStringPathMatcher,
} from './compilePathMatcher'
import { comparePathScore } from './generateRouteResolver'
import { mockWarn } from '../../tests/vitest-mock-warn'

describe('compileFilePathMatcher', () => {
  mockWarn()

  it('compiles params with a native parser', () => {
    expect(compileFilePathMatcher('users/[id=int]/[[tab]]'))
      .toMatchInlineSnapshot(`
      {
        "code": "new MatcherPatternPathDynamic(
          /^\\/users\\/([^/]+?)(?:\\/([^/]+?))?$/i,
          {
            id: [PARAM_PARSER_INT],
            tab: [/* no parser */, /* repeatable: false */, /* optional: */ true],
          },
          ["users",1,1],
          /* trailingSlash */
        )",
        "imports": [
          "MatcherPatternPathDynamic",
          "PARAM_PARSER_INT",
        ],
        "params": [
          {
            "name": "id",
            "optional": false,
            "repeatable": false,
          },
          {
            "name": "tab",
            "optional": true,
            "repeatable": false,
          },
        ],
        "score": [
          [
            300,
          ],
          [
            80,
          ],
          [
            70,
          ],
        ],
      }
    `)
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

describe('compileStringPathMatcher', () => {
  it('compiles a static path', () => {
    expect(compileStringPathMatcher('/users/list')).toMatchInlineSnapshot(`
      {
        "code": "new MatcherPatternPathStatic('/users/list', true)",
        "imports": [
          "MatcherPatternPathStatic",
        ],
        "params": [],
        "score": [
          [
            300,
          ],
          [
            300,
          ],
        ],
      }
    `)
  })

  it('compiles params', () => {
    expect(
      compileStringPathMatcher('/users/:id(\\d+)/:tab?', {
        caseSensitive: true,
      })
    ).toMatchInlineSnapshot(`
      {
        "code": "new MatcherPatternPathDynamic(
          /^\\/users\\/(\\d+)(?:\\/([^/]+?))?$/,
          {
            id: [/* no parser */],
            tab: [/* no parser */, /* repeatable: false */, /* optional: */ true],
          },
          ["users",1,1],
          /* trailingSlash */
        )",
        "imports": [
          "MatcherPatternPathDynamic",
        ],
        "params": [
          {
            "name": "id",
            "optional": false,
            "repeatable": false,
          },
          {
            "name": "tab",
            "optional": true,
            "repeatable": false,
          },
        ],
        "score": [
          [
            300,
          ],
          [
            80,
          ],
          [
            70,
          ],
        ],
      }
    `)
  })

  it('ignores the trailing slash option for a catch-all', () => {
    expect(
      compileStringPathMatcher('/:path(.*)*', { trailingSlash: 'always' }).code
    ).toMatchInlineSnapshot(`
      "new MatcherPatternPathDynamic(
          /^\\/(.*)?$/i,
          {
            path: [/* no parser */, /* repeatable: */ true, /* optional: */ true],
          },
          [0],
          null,
        )"
    `)
  })

  it('ignores the trailing slash of a static path', () => {
    expect(compileStringPathMatcher('/about', { trailingSlash: 'ignore' }))
      .toMatchInlineSnapshot(`
        {
          "code": "new MatcherPatternPathDynamic(
            /^\\/about\\/?$/i,
            {},
            ["about"],
            null,
          )",
          "imports": [
            "MatcherPatternPathDynamic",
          ],
          "params": [],
          "score": [
            [
              300,
            ],
          ],
        }
      `)
  })

  it('encodes static parts', () => {
    expect(compileStringPathMatcher('/café').code).toContain(`'/caf%C3%A9'`)
    const { code } = compileStringPathMatcher('/café/:id')
    expect(code).toContain(`/^\\/caf%C3%A9\\/([^/]+?)$/i`)
    expect(code).toContain(`["caf%C3%A9",1]`)
  })

  it('keeps encoded characters in static parts', () => {
    expect(compileStringPathMatcher('/caf%C3%A9').code).toContain(
      `'/caf%C3%A9'`
    )
    // a lone `%` is not a valid escape
    expect(compileStringPathMatcher('/100%').code).toContain(`'/100%25'`)
    const { code } = compileStringPathMatcher('/caf%C3%A9/:id')
    expect(code).toContain(`/^\\/caf%C3%A9\\/([^/]+?)$/i`)
    expect(code).toContain(`["caf%C3%A9",1]`)
  })
})

describe('comparePathScore', () => {
  it('sorts paths by priority', () => {
    const paths = [
      '/:path(.*)*',
      '/users/:id',
      '/users/:id?',
      '/users/new',
      '/',
    ]
    expect(
      paths
        .map(path => ({ path, score: compileStringPathMatcher(path).score }))
        .sort((a, b) => comparePathScore(a.score, b.score))
        .map(({ path }) => path)
    ).toEqual(['/users/new', '/users/:id', '/users/:id?', '/', '/:path(.*)*'])
  })
})
