import { describe, expect, it } from 'vitest'
import { compilePathMatcher } from './compilePathMatcher'
import { comparePathScore } from './generateRouteResolver'

describe('compilePathMatcher', () => {
  it('compiles a static path', () => {
    expect(compilePathMatcher('/users/list')).toMatchInlineSnapshot(`
      {
        "code": "new MatcherPatternPathStatic('/users/list', true)",
        "matcher": "MatcherPatternPathStatic",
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
      compilePathMatcher('/users/:id(\\d+)/:tab?', { caseSensitive: true })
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
        "matcher": "MatcherPatternPathDynamic",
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
    expect(compilePathMatcher('/:path(.*)*', { trailingSlash: 'always' }).code)
      .toMatchInlineSnapshot(`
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
    expect(compilePathMatcher('/about', { trailingSlash: 'ignore' }))
      .toMatchInlineSnapshot(`
      {
        "code": "new MatcherPatternPathDynamic(
          /^\\/about\\/?$/i,
          {},
          ["about"],
          null,
        )",
        "matcher": "MatcherPatternPathDynamic",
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
    expect(compilePathMatcher('/café').code).toContain(`'/caf%C3%A9'`)
    const { code } = compilePathMatcher('/café/:id')
    expect(code).toContain(`/^\\/caf%C3%A9\\/([^/]+?)$/i`)
    expect(code).toContain(`["caf%C3%A9",1]`)
  })

  it('keeps encoded characters in static parts', () => {
    expect(compilePathMatcher('/caf%C3%A9').code).toContain(`'/caf%C3%A9'`)
    // a lone `%` is not a valid escape
    expect(compilePathMatcher('/100%').code).toContain(`'/100%25'`)
    const { code } = compilePathMatcher('/caf%C3%A9/:id')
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
        .map(path => ({ path, score: compilePathMatcher(path).score }))
        .sort((a, b) => comparePathScore(a.score, b.score))
        .map(({ path }) => path)
    ).toEqual(['/users/new', '/users/:id', '/users/:id?', '/', '/:path(.*)*'])
  })
})
