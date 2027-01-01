import { tokenizePath, TokenType } from '../../src/matcher/pathTokenizer'
import { tokensToParser } from '../../src/matcher/pathParserRanker'
import { describe, expect, it } from 'vitest'

describe('Path parser', () => {
  describe('tokenizer', () => {
    it('root', () => {
      expect(tokenizePath('/')).toEqual([
        [{ type: TokenType.Static, value: '' }],
      ])
    })

    it('empty', () => {
      expect(tokenizePath('')).toEqual([[]])
    })

    it('not start with /', () => {
      expect(() => tokenizePath('a')).toThrowError(`"a" should be "/a"`)
    })

    it('throws if a repeatable param is not alone in its segment', () => {
      for (const path of [
        '/rep-:ids+',
        '/:ids+-end',
        '/:ids*-end',
        '/:ids(\\d+)+-end',
        '/:a-:ids+',
        '/:ids+:b',
        '/a/:ids+\\-',
      ]) {
        expect(() => tokenizePath(path), path).toThrowError(
          'is not alone in its segment'
        )
      }
      expect(() => tokenizePath('/a/:ids+/b/:other*')).not.toThrow()
    })

    it('escapes :', () => {
      expect(tokenizePath('/\\:')).toEqual([
        [{ type: TokenType.Static, value: ':' }],
      ])
    })

    it('escapes {', () => {
      expect(tokenizePath('/\\{')).toEqual([
        [{ type: TokenType.Static, value: '{' }],
      ])
    })

    it('escapes non-colon char after param', () => {
      expect(tokenizePath('/:foo\\-abc')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'foo',
            regexp: '',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: '-abc' },
        ],
      ])
    })

    it('escapes ) inside custom re to allow nested groups', () => {
      expect(tokenizePath('/:id((?:a-[^/]+\\)?)')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '(?:a-[^/]+)?',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('escapes + after empty custom re', () => {
      expect(tokenizePath('/:p()\\+')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'p',
            regexp: '',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: '+' },
        ],
      ])
    })

    it('escapes + after param', () => {
      expect(tokenizePath('/:p\\+')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'p',
            regexp: '',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: '+' },
        ],
      ])
    })

    it('escapes : after optional param with custom re', () => {
      expect(tokenizePath('/:foo([^:]+)?\\:abc')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'foo',
            regexp: '[^:]+',
            repeatable: false,
            optional: true,
          },
          { type: TokenType.Static, value: ':abc' },
        ],
      ])
    })

    it('escapes : after param', () => {
      expect(tokenizePath('/:foo\\:abc')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'foo',
            regexp: '',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: ':abc' },
        ],
      ])
    })

    it('escapes : after param with custom re', () => {
      expect(tokenizePath('/:foo([^:]+)\\:abc')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'foo',
            regexp: '[^:]+',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: ':abc' },
        ],
      ])
    })

    it('escapes : between two params', () => {
      expect(tokenizePath('/:foo([^:]+)\\::bar')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'foo',
            regexp: '[^:]+',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: ':' },
          {
            type: TokenType.Param,
            value: 'bar',
            regexp: '',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    // not sure how useful this is and if it's worth supporting because of the
    // cost to support the ranking as well
    it.skip('groups', () => {
      expect(tokenizePath('/one{-b_:id}')).toEqual([
        [
          { type: TokenType.Static, value: 'one' },
          {
            type: TokenType.Group,
            groups: [
              { type: TokenType.Static, value: '-b_' },
              { type: TokenType.Param, value: 'id' },
            ],
          },
        ],
      ])
    })

    // same as above
    it.skip('escapes } inside group', () => {
      expect(tokenizePath('/{\\{}')).toEqual([
        [{ type: TokenType.Static, value: '{' }],
      ])
    })

    it('escapes ( inside custom re', () => {
      expect(tokenizePath('/:a(\\))')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'a',
            regexp: ')',
            optional: false,
            repeatable: false,
          },
        ],
      ])
    })

    it('static single', () => {
      expect(tokenizePath('/home')).toEqual([
        [{ type: TokenType.Static, value: 'home' }],
      ])
    })

    it('static multiple', () => {
      expect(tokenizePath('/one/two/three')).toEqual([
        [{ type: TokenType.Static, value: 'one' }],
        [{ type: TokenType.Static, value: 'two' }],
        [{ type: TokenType.Static, value: 'three' }],
      ])
    })

    it('param single', () => {
      expect(tokenizePath('/:id')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param custom re', () => {
      expect(tokenizePath('/:id(\\d+)')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param custom re matching a literal closing paren', () => {
      expect(tokenizePath('/:id(\\d+\\\\\\))')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+\\)',
            repeatable: false,
            optional: false,
          },
        ],
      ])
      const parser = tokensToParser(tokenizePath('/:id(\\d+\\\\\\))'))
      expect(parser.parse('/42)')).toEqual({ id: '42)' })
      expect(parser.parse('/42')).toBeNull()
    })

    it('param custom re ending with escaped backslash', () => {
      expect(tokenizePath('/:id(\\\\)')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\\\',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param custom re followed by static', () => {
      expect(tokenizePath('/:id(\\d+)hey')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: false,
          },
          {
            type: TokenType.Static,
            value: 'hey',
          },
        ],
      ])
    })

    it('param custom re followed by new segment', () => {
      expect(tokenizePath('/:id(\\d+)/new')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: false,
          },
        ],
        [
          {
            type: TokenType.Static,
            value: 'new',
          },
        ],
      ])
    })

    it('param custom re followed by param without regex', () => {
      expect(tokenizePath('/:one(\\d+)/:two')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'one',
            regexp: '\\d+',
            repeatable: false,
            optional: false,
          },
        ],
        [
          {
            type: TokenType.Param,
            value: 'two',
            regexp: '',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param custom re?', () => {
      expect(tokenizePath('/:id(\\d+)?')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: true,
          },
        ],
      ])
    })

    it('param custom re? followed by static', () => {
      expect(tokenizePath('/:id(\\d+)?hey')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: true,
          },
          {
            type: TokenType.Static,
            value: 'hey',
          },
        ],
      ])
    })

    it('param custom re? followed by new segment', () => {
      expect(tokenizePath('/:id(\\d+)?/new')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: true,
          },
        ],
        [
          {
            type: TokenType.Static,
            value: 'new',
          },
        ],
      ])
    })

    it('param single?', () => {
      expect(tokenizePath('/:id?')).toEqual([
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '',
            repeatable: false,
            optional: true,
          },
        ],
      ])
    })

    it('param single+', () => {
      expect(tokenizePath('/:id+')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: true,
            optional: false,
          },
        ],
      ])
    })

    it('param single*', () => {
      expect(tokenizePath('/:id*')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: true,
            optional: true,
          },
        ],
      ])
    })

    it('param multiple', () => {
      expect(tokenizePath('/:id/:other')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
        ],
        [
          {
            type: TokenType.Param,
            value: 'other',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param multiple together', () => {
      expect(tokenizePath('/:id:other:more')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
          {
            type: TokenType.Param,
            value: 'other',
            repeatable: false,
            optional: false,
          },
          {
            type: TokenType.Param,
            value: 'more',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param with static in between', () => {
      expect(tokenizePath('/:id-:other')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
          {
            type: TokenType.Static,
            value: '-',
          },
          {
            type: TokenType.Param,
            value: 'other',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param with static beginning', () => {
      expect(tokenizePath('/hey-:id')).toMatchObject([
        [
          {
            type: TokenType.Static,
            value: 'hey-',
          },
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param with static end', () => {
      expect(tokenizePath('/:id-end')).toMatchObject([
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
          {
            type: TokenType.Static,
            value: '-end',
          },
        ],
      ])
    })
    // end of describe token
  })

  describe('tokensToParser', () => {
    function matchRegExp(
      expectedRe: string,
      ...args: Parameters<typeof tokensToParser>
    ) {
      const pathParser = tokensToParser(...args)
      const options = args[1] || {}
      expect(
        pathParser.re
          .toString()
          // remove the starting and ending slash of RegExp as well as any modifier
          // /^\\/home$/i -> ^\\@home$
          .replace(/(:?^\/|\/\w*$)/g, '')
          // remove escaped / to make it easier to write in tests
          .replace(/\\\//g, '/')
          // only check the trailing slash if we provided a strict option
          .replace(/\/\?\$?$/, 'strict' in options ? '$&' : '$')
      ).toBe(expectedRe)
    }

    it('static single', () => {
      matchRegExp('^/?$', [[]], { strict: false })
      matchRegExp('^/$', [[]], { strict: true })
    })

    it('regex special characters', () => {
      matchRegExp('^/foo\\+\\.\\*\\?$', [
        [{ type: TokenType.Static, value: 'foo+.*?' }],
      ])
      matchRegExp('^/foo\\$\\^$', [
        [{ type: TokenType.Static, value: 'foo$^' }],
      ])
      matchRegExp('^/foo\\[ea\\]$', [
        [{ type: TokenType.Static, value: 'foo[ea]' }],
      ])
      matchRegExp('^/foo\\(e\\|a\\)$', [
        [{ type: TokenType.Static, value: 'foo(e|a)' }],
      ])
      matchRegExp('^/(\\d+)\\{2\\}$', [
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: false,
          },
          { type: TokenType.Static, value: '{2}' },
        ],
      ])
    })

    it('strict /', () => {
      matchRegExp('^/$', [[{ type: TokenType.Static, value: '' }]], {
        strict: true,
      })
    })

    it('static single', () => {
      matchRegExp('^/home$', [[{ type: TokenType.Static, value: 'home' }]])
    })

    it('static multiple', () => {
      matchRegExp('^/home/other$', [
        [{ type: TokenType.Static, value: 'home' }],
        [{ type: TokenType.Static, value: 'other' }],
      ])
    })

    it('param single', () => {
      matchRegExp('^/([^/]+?)$', [
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param multiple', () => {
      matchRegExp('^/([^/]+?)/([^/]+?)$', [
        [
          {
            type: TokenType.Param,
            value: 'id',
            repeatable: false,
            optional: false,
          },
        ],
        [
          {
            type: TokenType.Param,
            value: 'two',
            repeatable: false,
            optional: false,
          },
        ],
      ])
    })

    it('param*', () => {
      matchRegExp('^(?:/((?:\\d+)(?:/(?:\\d+))*))?$', [
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: true,
            optional: true,
          },
        ],
      ])
    })

    it('param?', () => {
      matchRegExp(
        '^(?:/(\\d+))?/?$',
        [
          [
            {
              type: TokenType.Param,
              value: 'id',
              regexp: '\\d+',
              repeatable: false,
              optional: true,
            },
          ],
        ],
        { strict: false }
      )
    })

    it('static and param?', () => {
      matchRegExp('^/ab(?:/(\\d+))?$', [
        [
          {
            type: TokenType.Static,
            value: 'ab',
          },
        ],
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: false,
            optional: true,
          },
        ],
      ])
    })

    it('param+', () => {
      matchRegExp('^/((?:\\d+)(?:/(?:\\d+))*)$', [
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: true,
            optional: false,
          },
        ],
      ])
    })

    it('param followed by a separator and a param', () => {
      matchRegExp('^/([^/](?:(?!-)[^/])*)-([^/]+?)$', tokenizePath('/:a-:b'))
      matchRegExp(
        '^/([^/](?:(?!\\.json)[^/])*)\\.json([^/]+?)$',
        tokenizePath('/:a.json:b')
      )
      matchRegExp(
        '^/([^/](?:(?!\\|)[^/])*)\\|([^/]+?)$',
        tokenizePath('/:a|:b')
      )
      matchRegExp('^/([^/]+?)-(\\d+)$', tokenizePath('/:a-:b(\\d+)'))
      matchRegExp('^/([^/]+?)\\.json$', tokenizePath('/:a.json'))
    })

    it('static and param+', () => {
      matchRegExp('^/ab/((?:\\d+)(?:/(?:\\d+))*)$', [
        [
          {
            type: TokenType.Static,
            value: 'ab',
          },
        ],
        [
          {
            type: TokenType.Param,
            value: 'id',
            regexp: '\\d+',
            repeatable: true,
            optional: false,
          },
        ],
      ])
    })
    // end of describe
  })

  describe('parsing urls', () => {
    function matchParams(
      path: string,
      pathToTest: string,
      params: ReturnType<ReturnType<typeof tokensToParser>['parse']>,
      options?: Parameters<typeof tokensToParser>[1]
    ) {
      const pathParser = tokensToParser(tokenizePath(path), options)

      expect(pathParser.parse(pathToTest)).toEqual(params)
    }

    it('returns null if no match', () => {
      matchParams('/home', '/', null)
    })

    it('allows an empty root', () => {
      matchParams('', '/', {})
    })

    it('makes the difference between "" and "/" when strict', () => {
      matchParams('/foo', '/foo/', null, { strict: true })
      matchParams('/foo/', '/foo', null, { strict: true })
    })

    it('allows a trailing slash', () => {
      matchParams('/home', '/home/', {})
      matchParams('/a/b', '/a/b/', {})
    })

    it('enforces a trailing slash', () => {
      matchParams('/home/', '/home', null, { strict: true })
    })

    it('treats | in static parts as a literal character', () => {
      matchParams('/a|b', '/a|b', {})
      matchParams('/a|b', '/a', null)
      matchParams('/a|b', '/b', null)
      matchParams('/a|b', '/azzz', null)
      matchParams('/a|b', '/zzzb', null)
      matchParams('/foo|', '/foo|', {})
      matchParams('/foo|', '/', null)
      matchParams('/foo|', '/other', null)
      matchParams('/foo(e|a)', '/foo(e|a)', {})
      matchParams('/foo(e|a)', '/foo(e', null)
      matchParams('/:a-|:b', '/x-|y', { a: 'x', b: 'y' })
      matchParams('/:a-|:b', '/x-y', null)
      matchParams('/:a-|:b', '/y', null)
    })

    it('keeps | as alternation inside custom regexps', () => {
      matchParams('/:lang(en|fr)', '/en', { lang: 'en' })
      matchParams('/:lang(en|fr)', '/fr', { lang: 'fr' })
      matchParams('/:lang(en|fr)', '/de', null)
      matchParams('/a-:lang(en|fr)-b', '/a-fr-b', { lang: 'fr' })
      matchParams('/a-:lang(en|fr)-b', '/a-en', null)
      matchParams('/:lang(en|fr)+', '/en/fr', { lang: ['en', 'fr'] })
      matchParams('/:lang(en|fr)+', '/en/de', null)
      // static | next to a param with alternation
      matchParams('/:lang(en|fr)|x', '/en|x', { lang: 'en' })
      matchParams('/:lang(en|fr)|x', '/en', null)
      matchParams('/:lang(en|fr)|x', '/fr|y', null)
    })

    it('allow a trailing slash in repeated params', () => {
      matchParams('/a/:id+', '/a/b/c/d/', { id: ['b', 'c', 'd'] })
      matchParams('/a/:id*', '/a/b/c/d/', { id: ['b', 'c', 'd'] })
      matchParams('/a/:id*', '/a/', { id: '' })
      matchParams('/a/:id*', '/a', { id: '' })
    })

    it('allow no slash', () => {
      matchParams('/home', '/home/', null, { strict: true })
      matchParams('/home', '/home', {}, { strict: true })
    })

    it('is insensitive by default', () => {
      matchParams('/home', '/HOMe', {})
    })

    it('can be sensitive', () => {
      matchParams('/home', '/HOMe', null, { sensitive: true })
      matchParams('/home', '/home', {}, { sensitive: true })
    })

    it('can not match the beginning', () => {
      matchParams('/home', '/other/home', null, { start: true })
      matchParams('/home', '/other/home', {}, { start: false })
    })

    it('defaults to matching the end', () => {
      // The default should behave like `end: true`
      const optionSets = [{}, { end: true }]

      for (const options of optionSets) {
        matchParams('/home', '/home', {}, options)
        matchParams('/home', '/home/', {}, options)
        matchParams('/home', '/home/other', null, options)
        matchParams('/home', '/homepage', null, options)

        matchParams('/home/', '/home', {}, options)
        matchParams('/home/', '/home/', {}, options)
        matchParams('/home/', '/home/other', null, options)
        matchParams('/home/', '/homepage', null, options)
      }
    })

    it('can not match the end', () => {
      const options = { end: false }

      matchParams('/home', '/home', {}, options)
      matchParams('/home', '/home/', {}, options)
      matchParams('/home', '/home/other', {}, options)
      matchParams('/home', '/homepage', {}, options)

      matchParams('/home/:p', '/home', null, options)
      matchParams('/home/:p', '/home/', null, options)
      matchParams('/home/:p', '/home/a', { p: 'a' }, options)
      matchParams('/home/:p', '/home/a/', { p: 'a' }, options)
      matchParams('/home/:p', '/home/a/b', { p: 'a' }, options)
      matchParams('/home/:p', '/homepage', null, options)

      matchParams('/home/', '/home', {}, options)
      matchParams('/home/', '/home/', {}, options)
      matchParams('/home/', '/home/other', {}, options)
      matchParams('/home/', '/homepage', {}, options)

      matchParams('/home/:p/', '/home', null, options)
      matchParams('/home/:p/', '/home/', null, options)
      matchParams('/home/:p/', '/home/a', { p: 'a' }, options)
      matchParams('/home/:p/', '/home/a/', { p: 'a' }, options)
      matchParams('/home/:p/', '/home/a/b', { p: 'a' }, options)
      matchParams('/home/:p/', '/homepage', null, options)
    })

    it('can not match the end when strict', () => {
      const options = { end: false, strict: true }

      matchParams('/home', '/home', {}, options)
      matchParams('/home', '/home/', {}, options)
      matchParams('/home', '/home/other', {}, options)
      matchParams('/home', '/homepage', null, options)

      matchParams('/home/:p', '/home', null, options)
      matchParams('/home/:p', '/home/', null, options)
      matchParams('/home/:p', '/home/a', { p: 'a' }, options)
      matchParams('/home/:p', '/home/a/', { p: 'a' }, options)
      matchParams('/home/:p', '/home/a/b', { p: 'a' }, options)
      matchParams('/home/:p', '/homepage', null, options)

      matchParams('/home/', '/home', null, options)
      matchParams('/home/', '/home/', {}, options)
      matchParams('/home/', '/home/other', {}, options)
      matchParams('/home/', '/homepage', null, options)

      matchParams('/home/:p/', '/home', null, options)
      matchParams('/home/:p/', '/home/', null, options)
      matchParams('/home/:p/', '/home/a', null, options)
      matchParams('/home/:p/', '/home/a/', { p: 'a' }, options)
      matchParams('/home/:p/', '/home/a/b', { p: 'a' }, options)
      matchParams('/home/:p/', '/homepage', null, options)
    })

    it('should not match optional params + static without leading slash', () => {
      matchParams('/a/:p?-b', '/a-b', null)
      matchParams('/a/:p?-b', '/a/-b', { p: '' })
      matchParams('/a/:p?-b', '/a/e-b', { p: 'e' })
    })

    it('returns an empty object with no keys', () => {
      matchParams('/home', '/home', {})
    })

    it('param single', () => {
      matchParams('/:id', '/a', { id: 'a' })
    })

    it('param combined', () => {
      matchParams('/hey:a', '/heyedu', {
        a: 'edu',
      })
    })

    // TODO: better syntax? like /a/{b-:param}+
    // also to allow repeatable because otherwise groups are meaningless
    it('groups (extract a part of the param)', () => {
      matchParams('/a/:a(?:b-([^/]+\\)?)', '/a/b-one', {
        a: 'one',
      })
      matchParams('/a/:a(?:b-([^/]+\\)?)', '/a/b-', {
        a: '',
      })
      // non optional
      matchParams('/a/:a(?:b-([^/]+\\))', '/a/b-one', {
        a: 'one',
      })
    })

    it('catch all', () => {
      matchParams('/:rest(.*)', '/a/b/c', { rest: 'a/b/c' })
      matchParams('/:rest(.*)/no', '/a/b/c/no', { rest: 'a/b/c' })
    })

    it('catch all non-greedy', () => {
      matchParams('/:rest(.*?)/b/:other(.*)', '/a/b/c/b/d', {
        rest: 'a',
        other: 'c/b/d',
      })
    })

    it('repeatable catch all', () => {
      matchParams('/:rest(.*)*/end', '/end', { rest: '' })
      matchParams('/:rest(.*)*/end', '/a/end', { rest: ['a'] })
      matchParams('/:rest(.*)*/end', '/a/b/c/end', { rest: ['a', 'b', 'c'] })
      matchParams('/:rest(.*)*/end', '//end', { rest: '' })
      matchParams('/:rest(.*)*/end', '/a/b/c/endx', null)
      matchParams('/:rest(.*)+/end', '/a/b/c/end', { rest: ['a', 'b', 'c'] })
      matchParams('/:rest(.*)+/end', '/end', null)
    })

    it('repeatable lazy catch all keeps per-segment captures', () => {
      matchParams('/:rest(.*?)*/b/:other(.*)', '/a/b/c/b/d', {
        rest: ['a', 'b', 'c'],
        other: 'd',
      })
      matchParams('/:rest(.+?)*/b/:other(.*)', '/a/b/c/b/d', {
        rest: ['a', 'b', 'c'],
        other: 'd',
      })
    })

    it('repeatable .-wildcard params do not produce an ambiguous repeat pattern', () => {
      const pathParser = tokensToParser(tokenizePath('/:rest(.*)*/end'))
      expect(pathParser.re.source).not.toContain('(?:\\/(?:.*))*')
      // non `.` based or lazy repeatable params still need the repeat wrapper
      const nonWildcard = tokensToParser(tokenizePath('/:rest([^/]*)*/end'))
      expect(nonWildcard.re.source).toContain('(?:\\/(?:[^/]*))*')
      const lazy = tokensToParser(tokenizePath('/:rest(.*?)*/end'))
      expect(lazy.re.source).toContain('(?:\\/(?:.*?))*')
    })

    it('param multiple', () => {
      matchParams('/:a-:b-:c', '/one-two-three', {
        a: 'one',
        b: 'two',
        c: 'three',
      })
    })

    it('param multiple with ambiguous separators', () => {
      matchParams('/:a-:b', '/x-y-y', { a: 'x', b: 'y-y' })
      matchParams('/:a-:b', '/x--y', { a: 'x', b: '-y' })
      matchParams('/:a-:b-:c', '/x--y-z', { a: 'x', b: '-y', c: 'z' })
      matchParams('/:a-:b-:c', '/-x-y-z', { a: '-x', b: 'y', c: 'z' })
      matchParams('/:a-:b-:c', '/x-y', null)
      matchParams('/:a-:b-:c', '/x-y/z', null)
      matchParams('/:a-:b-:c.json', '/a-b-c-d.json', {
        a: 'a',
        b: 'b',
        c: 'c-d',
      })
      matchParams('/:a-:b-:c.json', '/a-b-c.json.json', {
        a: 'a',
        b: 'b',
        c: 'c.json',
      })
    })

    it('param multiple with multi-char separators', () => {
      matchParams('/:a--:b--:c', '/x---y--z', { a: 'x', b: '-y', c: 'z' })
      matchParams('/:a--:b--:c', '/x----y--z', { a: 'x', b: '--y', c: 'z' })
      matchParams('/:a()ab:b', '/xabab', { a: 'x', b: 'ab' })
      matchParams('/:a()ab:b', '/aabb', { a: 'a', b: 'b' })
      matchParams('/:a()aa:b', '/xaaa', { a: 'x', b: 'a' })
    })

    it('param multiple with regex special separators', () => {
      matchParams('/:a.:b.:c', '/1.2.3.4', { a: '1', b: '2', c: '3.4' })
      matchParams('/:a\\+:b', '/x+y+z', { a: 'x', b: 'y+z' })
      matchParams('/:a$:b^:c', '/1$2$3^4^5', { a: '1', b: '2$3', c: '4^5' })
      matchParams('/:a[:b]:c', '/1[2[3]4]5', { a: '1', b: '2[3', c: '4]5' })
    })

    it('param multiple with letter separators', () => {
      matchParams('/:a()X:b', '/1x2X3', { a: '1', b: '2X3' })
      matchParams(
        '/:a()X:b',
        '/1x2X3',
        { a: '1x2', b: '3' },
        { sensitive: true }
      )
    })

    it('param multiple with optional params', () => {
      matchParams('/:a?-:b-:c', '/-x-y', { a: '', b: 'x', c: 'y' })
      matchParams('/:a?-:b-:c', '/w-x-y', { a: 'w', b: 'x', c: 'y' })
      matchParams('/:a-:b?-:c', '/x--y', { a: 'x', b: '', c: 'y' })
    })

    it('param multiple without separator', () => {
      matchParams('/:a:b:c', '/xyzb', { a: 'x', b: 'y', c: 'zb' })
    })

    it('param with custom re followed by a separator and a param', () => {
      matchParams('/:a(\\d+)-:b', '/x-y', null)
      matchParams('/:a(\\d+)-:b-:c', '/1-2-3', { a: '1', b: '2', c: '3' })
    })

    it('param followed by a separator and a param with custom re', () => {
      matchParams('/:a-:b(\\d+)', '/x-y-1', { a: 'x-y', b: '1' })
      matchParams('/:a-:b(\\d+)', '/x-1-1', { a: 'x-1', b: '1' })
    })

    it('param followed by a static with | and a param', () => {
      matchParams('/:a-|:b-|:c', '/x-|y-|z', { a: 'x', b: 'y', c: 'z' })
      matchParams('/:a|:b', '/x|y|z', { a: 'x', b: 'y|z' })
      matchParams('/:a-|:b', '/x-y', null)
    })

    it('param multiple with a backreference in a custom re', () => {
      matchParams('/:a-:b-:c(\\1)', '/x-y-z-x-y', {
        a: 'x-y',
        b: 'z',
        c: 'x-y',
      })
      matchParams('/:a-:b/:c(\\1)', '/x-y-z/x-y', {
        a: 'x-y',
        b: 'z',
        c: 'x-y',
      })
    })

    it('param multiple with a long non matching path', () => {
      const parser = tokensToParser(tokenizePath('/:a-:b-:c.json'))
      const start = performance.now()
      expect(parser.parse('/' + '-'.repeat(5000) + 'X')).toBe(null)
      expect(performance.now() - start).toBeLessThan(1000)
    })

    it('param optional', () => {
      matchParams('/:a?', '/one', { a: 'one' })
      matchParams('/:a*', '/one', { a: ['one'] })
    })

    it('empty param optional', () => {
      matchParams('/:a?', '/', { a: '' })
      matchParams('/:a*', '/', { a: '' })
    })

    it('static then empty param optional', () => {
      matchParams('/a/:a?', '/a', { a: '' })
      matchParams('/a/:a?', '/a/a', { a: 'a' })
      matchParams('/a/:a?', '/a/a/', { a: 'a' })
      matchParams('/a/:a?', '/a/', { a: '' })
      matchParams('/a/:a*', '/a', { a: '' })
      matchParams('/a/:a*', '/a/', { a: '' })
    })

    it('static then param optional', () => {
      matchParams('/one/:a?', '/one/two', { a: 'two' })
      matchParams('/one/:a?', '/one/', { a: '' })
      // can only match one time
      matchParams('/one/:a?', '/one/two/three', null)
      matchParams('/one/:a*', '/one/two', { a: ['two'] })
    })

    it('param optional followed by static', () => {
      matchParams('/:a?/one', '/two/one', { a: 'two' })
      // since the first one is optional
      matchParams('/:a?/one', '/one', { a: '' })
      matchParams('/:a?/one', '/two', null)
      // can only match one time
      matchParams('/:a?/one', '/two/three/one', null)
      matchParams('/:a*/one', '/two/one', { a: ['two'] })
    })

    it('param repeatable', () => {
      matchParams('/:a+', '/one/two', {
        a: ['one', 'two'],
      })
      matchParams('/:a*', '/one/two', {
        a: ['one', 'two'],
      })
    })

    it('param repeatable with static', () => {
      matchParams('/one/:a+', '/one/two', {
        a: ['two'],
      })
      matchParams('/one/:a+', '/one/two/three', {
        a: ['two', 'three'],
      })
      matchParams('/one/:a*', '/one/two', {
        a: ['two'],
      })
      matchParams('/one/:a*', '/one/two/three', {
        a: ['two', 'three'],
      })
    })

    it('param followed by escaped colon and static', () => {
      matchParams('/:foo\\:abc', '/section:abc', { foo: 'section' })
      matchParams('/:foo\\:abc', '/sectionabc', null)
    })

    it('param with custom re followed by escaped colon and another param', () => {
      matchParams('/:foo([^:]+)\\::bar', '/section:aaabbbccc', {
        foo: 'section',
        bar: 'aaabbbccc',
      })
    })

    it('escaped + becomes part of static path, not a repeat modifier', () => {
      matchParams('/:p\\+', '/abc+', { p: 'abc' })
      matchParams('/:p\\+', '/abc', null)
      matchParams('/:p()\\+', '/abc+', { p: 'abc' })
    })

    // end of parsing urls
  })

  describe('generating urls', () => {
    function matchStringify(
      path: string,
      params: Exclude<
        ReturnType<ReturnType<typeof tokensToParser>['parse']>,
        null
      >,
      expectedUrl: string,
      options?: Parameters<typeof tokensToParser>[1]
    ) {
      const pathParser = tokensToParser(tokenizePath(path), options)

      expect(pathParser.stringify(params)).toEqual(expectedUrl)
    }

    it('no params one segment', () => {
      matchStringify('/home', {}, '/home')
    })

    it('works with trailing slash', () => {
      matchStringify('/home/', {}, '/home/')
      matchStringify('/home/', {}, '/home/', { strict: true })
    })

    it('single param one segment', () => {
      matchStringify('/:id', { id: 'one' }, '/one')
    })

    it('params with custom regexp', () => {
      matchStringify('/:id(\\d+)-:w(\\w+)', { id: '2', w: 'hey' }, '/2-hey')
    })

    it('multiple param one segment', () => {
      matchStringify('/:a-:b', { a: 'one', b: 'two' }, '/one-two')
    })

    it('repeatable params+', () => {
      matchStringify('/:a+', { a: ['one', 'two'] }, '/one/two')
    })

    it('repeatable params+ with extra segment', () => {
      matchStringify('/:a+/other', { a: ['one', 'two'] }, '/one/two/other')
    })

    it('repeatable params*', () => {
      matchStringify('/:a*', { a: ['one', 'two'] }, '/one/two')
    })

    it('static then optional param?', () => {
      matchStringify('/a/:a?', { a: '' }, '/a')
      matchStringify('/a/:a?', {}, '/a')
    })

    it('optional param?', () => {
      matchStringify('/:a?/other', { a: '' }, '/other')
      matchStringify('/:a?/other', {}, '/other')
    })

    it('optional param? with static segment', () => {
      matchStringify('/b-:a?/other', { a: '' }, '/b-/other')
      matchStringify('/b-:a?/other', {}, '/b-/other')
    })

    it('starting optional param? with static segment should not drop the initial /', () => {
      matchStringify('/a/:a?-other/other', { a: '' }, '/a/-other/other')
      matchStringify('/a/:a?-other/other', {}, '/a/-other/other')
      matchStringify('/a/:a?-other/other', { a: 'p' }, '/a/p-other/other')
    })

    it('optional param*', () => {
      matchStringify('/:a*/other', { a: '' }, '/other')
      matchStringify('/:a*/other', { a: [] }, '/other')
      matchStringify('/:a*/other', {}, '/other')
    })

    // end of generating urls
  })
})
