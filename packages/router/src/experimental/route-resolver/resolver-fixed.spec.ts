import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createFixedResolver,
  type EXPERIMENTAL_ResolverRecord_Matchable,
} from './resolver-fixed'
import { NO_MATCH_LOCATION } from './resolver-abstract'
import type {
  EmptyParams,
  MatcherPatternHash,
  MatcherQueryParams,
} from './matchers/matcher-pattern'
import { MatcherPatternPathStatic } from './matchers/matcher-pattern'
import {
  type MatcherPatternQuery,
  MatcherPatternQueryParam,
} from './matchers/matcher-pattern-query'
import { PARAM_PARSER_INT } from './matchers/param-parsers'
import { parseClassicPath } from './matchers/matcher-pattern-path-classic'
import { MatcherPatternPathStar } from './matchers/matcher-pattern-path-star'
import {
  EMPTY_PATH_PATTERN_MATCHER,
  USER_ID_PATH_PATTERN_MATCHER,
  ANY_PATH_PATTERN_MATCHER,
  ANY_HASH_PATTERN_MATCHER,
  PAGE_QUERY_PATTERN_MATCHER,
} from './matchers/test-utils'
import { miss } from './matchers/errors'
import { mockWarn } from '../../../__tests__/vitest-mock-warn'
import type { MatcherPatternPath } from './matchers/matcher-pattern'

// Additional pattern matchers for testing advanced scenarios
const USERS_ID_OTHER_PATH_MATCHER: MatcherPatternPath<{
  id: string
  other: string
}> = {
  match(path) {
    const match = path.match(/^\/users\/([^/]+)\/([^/]+)$/)
    if (!match) miss()
    return { id: match[1], other: match[2] }
  },
  build({ id, other }) {
    return `/users/${id}/${other}`
  },
}

const AB_PARAMS_PATH_MATCHER: MatcherPatternPath<{ a: string; b: string }> = {
  match(path) {
    const match = path.match(/^\/([^/]+)\/([^/]+)$/)
    if (!match) miss()
    return { a: match[1], b: match[2] }
  },
  build({ a, b }) {
    return `/${a}/${b}`
  },
}

const AB_OPTIONAL_PATH_MATCHER: MatcherPatternPath<
  { a: string; b: string | null },
  { a: string; b?: string | null }
> = {
  match(path) {
    const match = path.match(/^\/([^/]+)(?:\/([^/]+))?$/)
    if (!match) miss()
    return { a: match[1], b: match[2] ?? null }
  },
  build({ a, b }) {
    return b ? `/${a}/${b}` : `/${a}`
  },
}

const REPEATABLE_PARAM_MATCHER: MatcherPatternPath<{ p: string | string[] }> = {
  match(path) {
    const match = path.match(/^\/a\/(.+)$/)
    if (!match) miss()
    return { p: match[1].split('/') }
  },
  build({ p }) {
    const segments = Array.isArray(p) ? p : [p]
    return `/a/${segments.join('/')}`
  },
}

const OPTIONAL_NUMBER_HASH_MATCHER: MatcherPatternHash<{
  hash: number | null
}> = {
  match(hash) {
    if (!hash || hash === '#') return { hash: null }
    const num = Number(hash.slice(1))
    if (Number.isNaN(num)) miss('Hash must be a number')
    return { hash: num }
  },
  build({ hash }) {
    return hash != null ? `#${hash}` : ''
  },
}

const OPTIONAL_NUMBER_QUERY_MATCHER: MatcherPatternQuery<{
  count: number | null
}> = {
  match(query) {
    if (!query.count) return { count: null }
    const count = Number(query.count)
    if (Number.isNaN(count)) miss('Count must be a number')
    return { count }
  },
  build({ count }) {
    // return { count: count != null ? String(count) : null }
    return count != null ? { count: String(count) } : ({} as EmptyParams)
  },
}

describe('fixed resolver', () => {
  describe('new matchers', () => {
    it('static path', () => {
      const resolver = createFixedResolver([
        { name: 'root', path: new MatcherPatternPathStatic('/') },
        { name: 'users', path: new MatcherPatternPathStatic('/users') },
      ])

      expect(resolver.resolve({ path: '/' })).toMatchObject({
        fullPath: '/',
        path: '/',
        params: {},
        query: {},
        hash: '',
      })

      expect(resolver.resolve({ path: '/users' })).toMatchObject({
        fullPath: '/users',
        path: '/users',
        params: {},
        query: {},
        hash: '',
      })
    })

    it('dynamic path', () => {
      const resolver = createFixedResolver([
        {
          name: 'user-detail',
          path: USER_ID_PATH_PATTERN_MATCHER,
        },
      ])

      expect(resolver.resolve({ path: '/users/1' })).toMatchObject({
        fullPath: '/users/1',
        path: '/users/1',
        params: { id: 1 },
      })
    })
  })

  describe('resolve()', () => {
    describe('absolute locations as strings', () => {
      it('resolves string locations with no params', () => {
        const resolver = createFixedResolver([
          { name: 'root', path: EMPTY_PATH_PATTERN_MATCHER },
        ])

        expect(resolver.resolve('/?a=a&b=b#h')).toMatchObject({
          path: '/',
          params: {},
          query: { a: ['a'], b: ['b'] },
          hash: '#h',
        })
      })

      it('resolves a not found string', () => {
        const resolver = createFixedResolver([])
        expect(resolver.resolve('/bar?q=1#hash')).toEqual({
          ...NO_MATCH_LOCATION,
          fullPath: '/bar?q=1#hash',
          path: '/bar',
          query: { q: ['1'] },
          hash: '#hash',
          matched: [],
        })
      })

      it('encodes string locations but not object locations', () => {
        const resolver = createFixedResolver([
          { name: 'cafe', path: new MatcherPatternPathStatic('/caf%C3%A9') },
        ])

        expect(resolver.resolve('/café')).toMatchObject({
          name: 'cafe',
          fullPath: '/caf%C3%A9',
        })
        expect(resolver.resolve({ path: '/café' })).toMatchObject({
          ...NO_MATCH_LOCATION,
          fullPath: '/café',
        })
      })

      it('resolves string locations with params', () => {
        const resolver = createFixedResolver([
          { name: 'user-detail', path: USER_ID_PATH_PATTERN_MATCHER },
        ])

        expect(resolver.resolve('/users/1?a=a&b=b#h')).toMatchObject({
          path: '/users/1',
          params: { id: 1 },
          query: { a: ['a'], b: ['b'] },
          hash: '#h',
        })
        expect(resolver.resolve('/users/54?a=a&b=b#h')).toMatchObject({
          path: '/users/54',
          params: { id: 54 },
          query: { a: ['a'], b: ['b'] },
          hash: '#h',
        })
      })

      it('resolve string locations with query', () => {
        const resolver = createFixedResolver([
          {
            name: 'any-path',
            path: ANY_PATH_PATTERN_MATCHER,
            query: [PAGE_QUERY_PATTERN_MATCHER],
          },
        ])

        expect(resolver.resolve('/foo?page=100&b=b#h')).toMatchObject({
          params: { page: 100 },
          path: '/foo',
          query: {
            page: ['100'],
            b: ['b'],
          },
          hash: '#h',
        })
      })

      // TODO: Without a parser, the generated type is `string[]` but `?q&q=a`
      // gives `[null, 'a']`. Not fixed yet: `?q` may become `''` (like `?q=`)
      // instead of `null`, which would remove the mismatch.
      it.todo('resolves ?q without a value as an empty string in arrays', () => {
        const resolver = createFixedResolver([
          {
            name: 'any-path',
            path: ANY_PATH_PATTERN_MATCHER,
            query: [new MatcherPatternQueryParam('q', 'q', 'array')],
          },
        ])

        expect(resolver.resolve('/foo?q&q=a')).toMatchObject({
          params: { q: ['', 'a'] },
        })
      })

      it('resolves string locations with hash', () => {
        const resolver = createFixedResolver([
          {
            name: 'any-path',
            path: ANY_PATH_PATTERN_MATCHER,
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        expect(resolver.resolve('/foo?a=a&b=b#bar')).toMatchObject({
          hash: '#bar',
          params: { hash: 'bar' },
          path: '/foo',
          query: { a: ['a'], b: ['b'] },
        })
      })

      it('combines path, query and hash params', () => {
        const resolver = createFixedResolver([
          {
            name: 'user-detail',
            path: USER_ID_PATH_PATTERN_MATCHER,
            query: [PAGE_QUERY_PATTERN_MATCHER],
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        expect(resolver.resolve('/users/24?page=100#bar')).toMatchObject({
          params: { id: 24, page: 100, hash: 'bar' },
        })
      })
    })

    describe('relative locations', () => {
      it('resolves relative string locations', () => {
        const resolver = createFixedResolver([
          { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/nested/' })

        expect(resolver.resolve('foo', currentLocation)).toMatchObject({
          params: {},
          path: '/nested/foo',
          query: {},
          hash: '',
        })
        expect(resolver.resolve('../foo', currentLocation)).toMatchObject({
          params: {},
          path: '/foo',
          query: {},
          hash: '',
        })
        expect(resolver.resolve('./foo', currentLocation)).toMatchObject({
          params: {},
          path: '/nested/foo',
          query: {},
          hash: '',
        })
      })

      it('keeps extra properties like state and replace from target location', () => {
        const resolver = createFixedResolver([
          { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/bar' })

        // extra parameters that should be preserved
        const extra = { state: { a: 1 }, replace: true }

        for (const path of ['foo', './foo', '../foo']) {
          expect(
            resolver.resolve(
              {
                // done this way because TS accepts this kind of combination
                path,
                ...extra,
              },
              currentLocation
            )
          ).toMatchObject({
            params: {},
            path: '/foo',
            query: {},
            hash: {},
            state: { a: 1 },
            replace: true,
          })
        }
      })

      it('resolves relative object locations', () => {
        const resolver = createFixedResolver([
          { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/nested/' })

        expect(
          resolver.resolve({ path: 'foo' }, currentLocation)
        ).toMatchObject({
          params: {},
          path: '/nested/foo',
          fullPath: '/nested/foo',
          query: {},
          hash: '',
        })
        expect(
          resolver.resolve({ path: '../foo' }, currentLocation)
        ).toMatchObject({
          params: {},
          path: '/foo',
          fullPath: '/foo',
          query: {},
          hash: '',
        })
        expect(
          resolver.resolve({ path: './foo' }, currentLocation)
        ).toMatchObject({
          params: {},
          path: '/nested/foo',
          fullPath: '/nested/foo',
          query: {},
          hash: '',
        })
      })

      it('merges params with current location', () => {
        const resolver = createFixedResolver([
          { name: 'ab', path: AB_PARAMS_PATH_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/A/B' })

        expect(
          resolver.resolve({ params: { b: 'b' } }, currentLocation)
        ).toMatchObject({
          name: 'ab',
          path: '/A/b',
          params: { a: 'A', b: 'b' },
        })
      })

      it('reuses the current location if passed', () => {
        const resolver = createFixedResolver([
          { name: 'ab', path: AB_PARAMS_PATH_MATCHER },
        ])

        const currentLocation = resolver.resolve('/A/B?q=1&q=2#h')

        expect(
          resolver.resolve(
            { name: 'ab', params: { a: 'a', b: 'b' } },
            currentLocation
          )
        ).toMatchObject({
          fullPath: '/a/b?q=1&q=2#h',
          params: { a: 'a', b: 'b' },
          query: { q: ['1', '2'] },
          hash: '#h',
        })
      })

      it('keeps params if not provided', () => {
        const resolver = createFixedResolver([
          { name: 'user-edit', path: USERS_ID_OTHER_PATH_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/users/ed/user' })

        expect(resolver.resolve({}, currentLocation)).toMatchObject({
          name: 'user-edit',
          path: '/users/ed/user',
          params: { id: 'ed', other: 'user' },
        })
      })

      it('replaces params even with no name', () => {
        const resolver = createFixedResolver([
          { name: 'user-edit', path: USERS_ID_OTHER_PATH_MATCHER },
        ])

        const currentLocation = resolver.resolve({ path: '/users/ed/user' })

        expect(
          resolver.resolve(
            { params: { id: 'posva', other: 'admin' } },
            currentLocation
          )
        ).toMatchObject({
          path: '/users/posva/admin',
        })
      })

      it('preserves currentLocation.hash in relative-by-name navigation without to.hash', () => {
        const resolver = createFixedResolver([
          {
            name: 'home',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        const currentLocation = resolver.resolve('/#current-hash')

        expect(resolver.resolve({}, currentLocation)).toMatchObject({
          name: 'home',
          path: '/',
          hash: '#current-hash',
        })
      })

      it('uses currentLocation values when matcher and to values are nullish', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [PAGE_QUERY_PATTERN_MATCHER],
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        // Create currentLocation using the resolver to ensure it's properly formed
        const currentLocation = resolver.resolve({
          name: 'page',
          params: { page: 10, hash: 'current' },
          query: { existing: 'value' },
        })

        // Verify currentLocation was created correctly
        expect(currentLocation).toMatchObject({
          name: 'page',
          path: '/',
          params: { page: 10, hash: 'current' },
          query: { existing: ['value'], page: ['10'] }, // matcher adds page to query
          hash: '#current', // matcher builds hash from params
          fullPath: '/?existing=value&page=10#current',
        })

        // Now test that relative navigation preserves currentLocation values
        expect(resolver.resolve({}, currentLocation)).toMatchObject({
          name: 'page',
          path: '/',
          params: { page: 10, hash: 'current' }, // from currentLocation
          query: { existing: ['value'], page: ['10'] }, // matcher builds with currentLocation params
          hash: '#current', // matcher builds with currentLocation params
          fullPath: '/?existing=value&page=10#current',
        })
      })

      describe('removes a query param set to nullish', () => {
        const resolver = createFixedResolver([
          {
            name: 'list',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [
              new MatcherPatternQueryParam(
                'page',
                'page',
                'value',
                PARAM_PARSER_INT,
                1
              ),
              new MatcherPatternQueryParam('q', 'q', 'value'),
            ],
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])
        const current = resolver.resolve('/?page=5&q=a&other=x#h')

        it('with a default', () => {
          expect(
            resolver.resolve({ params: { page: undefined } }, current)
          ).toMatchObject({
            fullPath: '/?q=a&other=x#h',
            params: { page: 1, q: 'a' },
          })
        })

        it('without a default', () => {
          expect(
            resolver.resolve({ params: { q: undefined } }, current)
          ).toMatchObject({
            fullPath: '/?page=5&other=x#h',
            params: { page: 5, q: undefined },
          })
        })

        it('with null', () => {
          expect(
            resolver.resolve({ params: { page: null, q: null } }, current)
          ).toMatchObject({
            fullPath: '/?other=x#h',
            params: { page: 1, q: undefined },
          })
        })

        it('from the query', () => {
          expect(
            resolver.resolve({ query: { other: undefined } }, current)
          ).toMatchObject({
            fullPath: '/?page=5&q=a#h',
            query: { page: ['5'], q: ['a'] },
          })
        })
      })
    })

    describe('absolute locations', () => {
      it('resolves an absolute string location', () => {
        const resolver = createFixedResolver([
          { name: 'root', path: EMPTY_PATH_PATTERN_MATCHER },
        ])
        expect(resolver.resolve('/')).toMatchObject({
          fullPath: '/',
          path: '/',
          params: {},
          query: {},
          hash: '',
        })
      })

      it('resolves an absolute object location', () => {
        const resolver = createFixedResolver([
          { name: 'root', path: EMPTY_PATH_PATTERN_MATCHER },
        ])
        expect(resolver.resolve({ path: '/' })).toMatchObject({
          fullPath: '/',
          path: '/',
          params: {},
          query: {},
          hash: '',
        })
      })

      it('treats object path as pathname only (no query/hash parsing)', () => {
        const resolver = createFixedResolver([
          { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
        ])
        // Object with path containing query/hash should treat entire string as pathname
        expect(resolver.resolve({ path: '/?a=a&b=b#h' })).toMatchObject({
          path: '/?a=a&b=b#h',
          query: {},
          hash: '',
          params: { pathMatch: '/?a=a&b=b#h' },
        })
      })

      it('keeps extra properties like state and replace from target location', () => {
        const resolver = createFixedResolver([
          { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
        ])

        // extra parameters that should be preserved
        const extra = { state: { a: 1 }, replace: true }

        expect(
          resolver.resolve({
            // done this way because TS accepts this kind of combination
            path: '/foo',
            ...extra,
          })
        ).toMatchObject({
          params: {},
          path: '/foo',
          query: {},
          hash: {},
          state: { a: 1 },
          replace: true,
        })
      })
    })

    describe('named locations', () => {
      it('parses a query param passed in query and omitted from params', () => {
        const resolver = createFixedResolver([
          {
            name: 'list',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [
              new MatcherPatternQueryParam(
                'page',
                'page',
                'value',
                PARAM_PARSER_INT,
                1
              ),
            ],
          },
        ])

        expect(
          resolver.resolve({
            name: 'list',
            params: {},
            query: { page: '3', other: 'x' },
          })
        ).toMatchObject({
          fullPath: '/?page=3&other=x',
          params: { page: 3 },
        })
      })

      it('resolves named locations with no params', () => {
        const resolver = createFixedResolver([
          {
            name: 'home',
            path: EMPTY_PATH_PATTERN_MATCHER,
          },
        ])

        expect(resolver.resolve({ name: 'home', params: {} })).toMatchObject({
          name: 'home',
          path: '/',
          params: {},
          query: {},
          hash: '',
        })
      })

      it('resolves named locations with params', () => {
        const resolver = createFixedResolver([
          { name: 'user-edit', path: USERS_ID_OTHER_PATH_MATCHER },
        ])

        expect(
          resolver.resolve({
            name: 'user-edit',
            params: { id: 'posva', other: 'admin' },
          })
        ).toMatchObject({
          name: 'user-edit',
          path: '/users/posva/admin',
          params: { id: 'posva', other: 'admin' },
        })
      })

      it('ignores the path when a name is given', () => {
        const resolver = createFixedResolver([
          { name: 'user-edit', path: USERS_ID_OTHER_PATH_MATCHER },
        ])

        const location = {
          name: 'user-edit',
          path: '/other',
          params: { id: 'posva', other: 'admin' },
        }
        expect(
          // @ts-expect-error: name and path together are not typed
          resolver.resolve(location)
        ).toMatchObject({ name: 'user-edit', path: '/users/posva/admin' })
      })

      it('throws if named route does not exist', () => {
        const resolver = createFixedResolver([])

        expect(() =>
          resolver.resolve({ name: 'nonexistent', params: {} })
        ).toThrowError('Record "nonexistent" not found')
      })

      it('does not use the current route when the name is empty', () => {
        const resolver = createFixedResolver([
          { name: 'home', path: EMPTY_PATH_PATTERN_MATCHER },
        ])
        expect(() =>
          resolver.resolve({ name: '', params: {} }, resolver.resolve('/'))
        ).toThrowError('Record "" not found')
      })

      describe('in production', () => {
        beforeEach(() => {
          __DEV__ = false
        })
        afterEach(() => {
          __DEV__ = true
        })

        it('names the route that does not exist', () => {
          const resolver = createFixedResolver([])
          expect(() =>
            resolver.resolve({ name: 'nonexistent', params: {} })
          ).toThrowError('Record "nonexistent" not found')
        })

        it('throws an Error that names the route with a missing param', () => {
          const resolver = createFixedResolver([
            { name: 'user', path: parseClassicPath('/users/:id') },
          ])
          expect(() =>
            resolver.resolve({ name: 'user', params: {} })
          ).toThrowError('Invalid params for "user"')
        })
      })

      it('keeps extra properties like state and replace from target location', () => {
        const resolver = createFixedResolver([
          { name: 'home', path: EMPTY_PATH_PATTERN_MATCHER },
        ])

        // extra parameters that should be preserved
        const extra = { state: { a: 1 }, replace: true }

        expect(
          resolver.resolve({
            // done this way because TS accepts this kind of combination
            name: 'home',
            params: {},
            ...extra,
          })
        ).toMatchObject({
          name: 'home',
          params: {},
          path: '/',
          query: {},
          hash: {},
          state: { a: 1 },
          replace: true,
        })
      })

      it('resolves named locations with explicit query', () => {
        const resolver = createFixedResolver([
          {
            name: 'home',
            path: EMPTY_PATH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'home',
            params: {},
            query: { foo: 'bar', baz: 'qux' },
          })
        ).toMatchObject({
          name: 'home',
          path: '/',
          params: {},
          query: { foo: ['bar'], baz: ['qux'] },
          hash: '',
          fullPath: '/?foo=bar&baz=qux',
        })
      })

      it('resolves named locations with explicit hash', () => {
        const resolver = createFixedResolver([
          {
            name: 'home',
            path: EMPTY_PATH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'home',
            params: {},
            hash: '#section',
          })
        ).toMatchObject({
          name: 'home',
          path: '/',
          params: {},
          query: {},
          hash: '#section',
          fullPath: '/#section',
        })
      })

      it('resolves named locations with both query and hash', () => {
        const resolver = createFixedResolver([
          {
            name: 'home',
            path: EMPTY_PATH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'home',
            params: {},
            query: { page: '1' },
            hash: '#top',
          })
        ).toMatchObject({
          name: 'home',
          path: '/',
          params: {},
          query: { page: ['1'] },
          hash: '#top',
          fullPath: '/?page=1#top',
        })
      })

      it('resolves named locations with params, query, and hash', () => {
        const resolver = createFixedResolver([
          { name: 'user-edit', path: USERS_ID_OTHER_PATH_MATCHER },
        ])

        expect(
          resolver.resolve({
            name: 'user-edit',
            params: { id: 'posva', other: 'profile' },
            query: { tab: 'settings' },
            hash: '#bio',
          })
        ).toMatchObject({
          name: 'user-edit',
          path: '/users/posva/profile',
          params: { id: 'posva', other: 'profile' },
          query: { tab: ['settings'] },
          hash: '#bio',
          fullPath: '/users/posva/profile?tab=settings#bio',
        })
      })

      it('query matcher params take precedence over to.query', () => {
        const resolver = createFixedResolver([
          {
            name: 'search',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [PAGE_QUERY_PATTERN_MATCHER],
          },
        ])

        expect(
          resolver.resolve({
            name: 'search',
            params: { page: 42 },
            query: { page: '1', other: 'value' },
          })
        ).toMatchObject({
          name: 'search',
          path: '/',
          params: { page: 42 },
          query: { page: ['42'], other: ['value'] }, // matcher param overrides to.query
          fullPath: '/?page=42&other=value',
        })
      })

      it('hash matcher params take precedence over to.hash', () => {
        const resolver = createFixedResolver([
          {
            name: 'document',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'document',
            params: { hash: 'section1' },
            hash: '#section2',
          })
        ).toMatchObject({
          name: 'document',
          path: '/',
          params: { hash: 'section1' },
          hash: '#section1', // matcher param overrides to.hash
          fullPath: '/#section1',
        })
      })

      it('preserves hash from param even if empty', () => {
        const resolver = createFixedResolver([
          {
            name: 'document',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'document',
            params: { hash: '' },
            hash: '#fallback',
          })
        ).toMatchObject({
          name: 'document',
          path: '/',
          params: { hash: null },
          hash: '',
          fullPath: '/',
        })
      })

      it('combines query and hash matchers correctly', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [PAGE_QUERY_PATTERN_MATCHER],
            hash: ANY_HASH_PATTERN_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'page',
            params: { page: 5, hash: 'top' },
            query: { page: '1', sort: 'name' },
            hash: '#bottom',
          })
        ).toMatchObject({
          name: 'page',
          path: '/',
          params: { page: 5, hash: 'top' },
          query: { page: ['5'], sort: ['name'] }, // matcher overrides, regular query preserved
          hash: '#top', // matcher overrides to.hash
          fullPath: '/?page=5&sort=name#top',
        })
      })
    })

    describe('manual values breaking re-resolution', () => {
      it('throws when manual hash cannot be parsed by hash matcher', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: OPTIONAL_NUMBER_HASH_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'page',
            params: {},
            hash: '#invalid-text',
          })
        ).toMatchObject({
          name: 'page',
          params: { hash: null },
          fullPath: '/',
          hash: '',
        })
      })

      it('throws when manual query cannot be parsed by query matcher', () => {
        const resolver = createFixedResolver([
          {
            name: 'search',
            path: EMPTY_PATH_PATTERN_MATCHER,
            // this query returns {} if no count is provided as a param
            // that {} gets merged with the invalid query and throws
            query: [OPTIONAL_NUMBER_QUERY_MATCHER],
          },
        ])

        expect(() =>
          resolver.resolve({
            name: 'search',
            params: {},
            query: { count: 'invalid', other: 'value' }, // Not a number
          })
        ).toThrowError('Invalid params for "search"')
      })

      it('ignores the hash if a parser is provided', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: OPTIONAL_NUMBER_HASH_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'page',
            params: {},
            hash: '#42',
          })
        ).toEqual({
          name: 'page',
          params: { hash: null },
          fullPath: '/',
          path: '/',
          query: {},
          hash: '',
          matched: expect.any(Array),
        })
      })

      it('succeeds and parses when manual query is valid for matcher', () => {
        const resolver = createFixedResolver([
          {
            name: 'search',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [OPTIONAL_NUMBER_QUERY_MATCHER],
          },
        ])

        expect(
          resolver.resolve({
            name: 'search',
            params: {},
            query: { count: '10', other: 'value' }, // Valid number
          })
        ).toEqual({
          name: 'search',
          path: '/',
          params: { count: 10 },
          query: { count: ['10'], other: ['value'] },
          hash: '',
          fullPath: '/?count=10&other=value',
          matched: expect.any(Array),
        })
      })

      it('keeps other query values that are not params', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [OPTIONAL_NUMBER_QUERY_MATCHER],
            hash: OPTIONAL_NUMBER_HASH_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'page',
            params: { hash: 42 },
            query: { count: '10', other: 'value' },
          })
        ).toEqual({
          name: 'page',
          path: '/',
          params: { count: 10, hash: 42 },
          query: { count: ['10'], other: ['value'] },
          hash: '#42',
          fullPath: '/?count=10&other=value#42',
          matched: expect.any(Array),
        })
      })

      it('ignores manual hash if defined as param', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: OPTIONAL_NUMBER_HASH_MATCHER,
          },
        ])

        expect(
          resolver.resolve({
            name: 'page',
            params: { hash: 100 },
            hash: '#invalid',
          })
        ).toMatchObject({
          name: 'page',
          params: { hash: 100 },
          hash: '#100',
        })
      })

      it('preserves currentLocation hash fallback when no manual values', () => {
        const resolver = createFixedResolver([
          {
            name: 'page',
            path: EMPTY_PATH_PATTERN_MATCHER,
            hash: OPTIONAL_NUMBER_HASH_MATCHER,
          },
        ])

        const currentLocation = resolver.resolve({
          name: 'page',
          params: { hash: 50 },
        })

        // No manual values, should preserve currentLocation
        expect(resolver.resolve({}, currentLocation)).toEqual({
          name: 'page',
          path: '/',
          params: { hash: 50 },
          hash: '#50',
          fullPath: '/#50',
          query: {},
          matched: expect.any(Array),
        })
      })

      it('preserves currentLocation query fallback when no manual values', () => {
        const resolver = createFixedResolver([
          {
            name: 'search',
            path: EMPTY_PATH_PATTERN_MATCHER,
            query: [OPTIONAL_NUMBER_QUERY_MATCHER],
          },
        ])

        const currentLocation = resolver.resolve({
          name: 'search',
          params: { count: 20 },
        })

        expect(
          resolver.resolve(
            {
              query: {
                other: 'value',
              },
            },
            currentLocation
          )
        ).toMatchObject({
          name: 'search',
          path: '/',
          params: { count: 20 },
          query: { count: ['20'], other: ['value'] },
          fullPath: '/?count=20&other=value',
        })
      })
    })

    describe('encoding', () => {
      const resolver = createFixedResolver([
        { name: 'any-path', path: ANY_PATH_PATTERN_MATCHER },
      ])
      describe('decodes', () => {
        it('handles encoded string path', () => {
          expect(resolver.resolve({ path: '/%23%2F%3F' })).toMatchObject({
            fullPath: '/%23%2F%3F',
            path: '/%23%2F%3F',
            query: {},
            // we don't test params here because it's matcher's responsibility to encode the path
            hash: '',
          })
        })

        it('decodes query from a string', () => {
          expect(resolver.resolve('/foo?foo=%23%2F%3F')).toMatchObject({
            path: '/foo',
            fullPath: '/foo?foo=%23%2F%3F',
            query: { foo: ['#/?'] },
          })
        })

        it('passes a decoded query to the matcher', () => {
          const resolver = createFixedResolver([
            {
              name: 'query',
              path: EMPTY_PATH_PATTERN_MATCHER,
              query: [
                {
                  match(q) {
                    return { q }
                  },
                  build({ q }) {
                    return { ...q }
                  },
                } satisfies MatcherPatternQuery<{ q: MatcherQueryParams }>,
              ],
            },
          ])
          expect(resolver.resolve('/?%23%2F%3F=%23%2F%3F')).toMatchObject({
            params: { q: { '#/?': ['#/?'] } },
          })
        })

        it('keeps the hash from a string as it is, like location.hash', () => {
          expect(resolver.resolve('/foo#%22')).toMatchObject({
            path: '/foo',
            fullPath: '/foo#%22',
            hash: '#%22',
          })
        })

        it('keeps encoded reserved characters in the hash', () => {
          expect(resolver.resolve('/foo#%26')).toMatchObject({
            fullPath: '/foo#%26',
            hash: '#%26',
          })
          expect(resolver.resolve('/foo#a=b%26c&d=e')).toMatchObject({
            fullPath: '/foo#a=b%26c&d=e',
            hash: '#a=b%26c&d=e',
          })
        })

        it('resolving the fullPath of a resolved location is idempotent', () => {
          for (const url of [
            '/foo#%26',
            '/foo#a=b%26c&d=e',
            '/foo#%22%20%25',
            '/foo#caf%C3%A9',
            '/foo#100%',
          ]) {
            const location = resolver.resolve(url as `/${string}`)
            const again = resolver.resolve(location.fullPath as `/${string}`)
            expect(again.hash).toBe(location.hash)
            expect(again.fullPath).toBe(location.fullPath)
          }
        })
      })

      describe('encodes', () => {
        it('encodes the query', () => {
          expect(
            resolver.resolve({ path: '/foo', query: { foo: '"' } })
          ).toMatchObject({
            fullPath: '/foo?foo=%22',
            query: { foo: ['"'] },
          })
        })

        it('protects the hash like setting url.hash', () => {
          expect(resolver.resolve({ path: '/foo', hash: '#"' })).toMatchObject({
            fullPath: '/foo#%22',
            hash: '#%22',
          })
          expect(
            resolver.resolve({ path: '/foo', hash: '#a b' })
          ).toMatchObject({
            fullPath: '/foo#a%20b',
            hash: '#a%20b',
          })
        })

        it('keeps a pre-encoded hash as it is', () => {
          expect(
            resolver.resolve({ path: '/foo', hash: '#a=b%26c&d=e' })
          ).toMatchObject({
            fullPath: '/foo#a=b%26c&d=e',
            hash: '#a=b%26c&d=e',
          })
        })

        it('round trips a hash through the URL', () => {
          const location = resolver.resolve({
            path: '/foo',
            hash: '#Hell 20% of es¶ña',
          })
          expect(location).toMatchObject({
            fullPath: '/foo#Hell%2020%%20of%20es%C2%B6%C3%B1a',
            hash: '#Hell%2020%%20of%20es%C2%B6%C3%B1a',
          })
          expect(
            resolver.resolve(location.fullPath as `/${string}`)
          ).toMatchObject({
            fullPath: location.fullPath,
            hash: location.hash,
          })
        })
      })
    })

    describe('multiple parameters', () => {
      it('resolves paths with multiple params', () => {
        const resolver = createFixedResolver([
          { name: 'user', path: USERS_ID_OTHER_PATH_MATCHER },
          { name: 'ab', path: AB_PARAMS_PATH_MATCHER },
        ])

        expect(resolver.resolve({ path: '/users/posva/hey' })).toMatchObject({
          name: 'user',
          params: { id: 'posva', other: 'hey' },
          path: '/users/posva/hey',
        })

        expect(resolver.resolve({ path: '/foo/bar' })).toMatchObject({
          name: 'ab',
          params: { a: 'foo', b: 'bar' },
          path: '/foo/bar',
        })
      })
    })

    describe('repeatable parameters', () => {
      it('resolves array of params for repeatable params', () => {
        const resolver = createFixedResolver([
          { name: 'repeatable', path: REPEATABLE_PARAM_MATCHER },
        ])

        expect(
          resolver.resolve({
            name: 'repeatable',
            params: { p: ['b', 'c', 'd'] },
          })
        ).toMatchObject({
          name: 'repeatable',
          path: '/a/b/c/d',
          params: { p: ['b', 'c', 'd'] },
        })
      })

      it('resolves single param for repeatable params', () => {
        const resolver = createFixedResolver([
          { name: 'repeatable', path: REPEATABLE_PARAM_MATCHER },
        ])

        expect(
          resolver.resolve({ name: 'repeatable', params: { p: 'b' } })
        ).toMatchObject({
          name: 'repeatable',
          path: '/a/b',
          params: { p: ['b'] },
        })
      })

      it('keeps repeated params as array when provided through path', () => {
        const resolver = createFixedResolver([
          { name: 'repeatable', path: REPEATABLE_PARAM_MATCHER },
        ])

        expect(resolver.resolve({ path: '/a/b/c' })).toMatchObject({
          name: 'repeatable',
          params: { p: ['b', 'c'] },
        })
        expect(resolver.resolve({ path: '/a/b' })).toMatchObject({
          name: 'repeatable',
          params: { p: ['b'] },
        })
      })
    })

    describe('optional parameters', () => {
      it('handles optional trailing param', () => {
        const resolver = createFixedResolver([
          { name: 'optional', path: AB_OPTIONAL_PATH_MATCHER },
        ])

        expect(resolver.resolve({ path: '/foo' })).toMatchObject({
          name: 'optional',
          params: { a: 'foo', b: null },
          path: '/foo',
        })

        expect(resolver.resolve({ path: '/foo/bar' })).toMatchObject({
          name: 'optional',
          params: { a: 'foo', b: 'bar' },
          path: '/foo/bar',
        })
      })

      it('drops optional params in named location', () => {
        const resolver = createFixedResolver([
          { name: 'optional', path: AB_OPTIONAL_PATH_MATCHER },
        ])

        expect(
          resolver.resolve({ name: 'optional', params: { a: 'b' } })
        ).toMatchObject({
          name: 'optional',
          path: '/b',
          params: { a: 'b', b: null },
        })
      })

      it('normalizes optional params passed as empty strings', () => {
        const resolver = createFixedResolver([
          { name: 'optional', path: AB_OPTIONAL_PATH_MATCHER },
        ])

        expect(
          resolver.resolve({ name: 'optional', params: { a: 'b', b: '' } })
        ).toMatchObject({
          name: 'optional',
          path: '/b',
          params: { a: 'b', b: null },
        })
      })
    })

    it('has strict trailing slash handling', () => {
      const resolver = createFixedResolver([
        { name: 'home', path: new MatcherPatternPathStatic('/home') },
        { name: 'home-slash', path: new MatcherPatternPathStatic('/home/') },
      ])

      expect(resolver.resolve({ path: '/home' })).toMatchObject({
        name: 'home',
        path: '/home',
      })

      expect(resolver.resolve({ path: '/home/' })).toMatchObject({
        name: 'home-slash',
        path: '/home/',
      })
    })

    describe('nested routes', () => {
      it('resolves child routes with parent-child relationships', () => {
        const parentRecord = {
          name: 'parent',
          path: new MatcherPatternPathStatic('/parent'),
          parent: null,
        }

        const childRecord = {
          name: 'child',
          path: new MatcherPatternPathStatic('/child'),
          parent: parentRecord,
        }

        const resolver = createFixedResolver([parentRecord, childRecord])

        expect(resolver.resolve({ path: '/child' })).toMatchObject({
          name: 'child',
          path: '/child',
          matched: [parentRecord, childRecord],
        })
      })

      it('resolves child routes with params', () => {
        const parentRecord = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
          parent: null,
        }

        const childRecord = {
          name: 'user-detail',
          path: USER_ID_PATH_PATTERN_MATCHER,
          parent: parentRecord,
        }

        const resolver = createFixedResolver([parentRecord, childRecord])

        expect(resolver.resolve({ path: '/users/123' })).toMatchObject({
          name: 'user-detail',
          params: { id: 123 },
          matched: [parentRecord, childRecord],
        })
      })
    })

    describe('aliases', () => {
      // A matcher for /people/:id to use as an alias path
      const PEOPLE_ID_PATH_PATTERN_MATCHER: MatcherPatternPath<{
        id: number
      }> = {
        match(value) {
          const match = value.match(/^\/people\/(\d+)$/)
          if (!match?.[1]) miss()
          const id = Number(match[1])
          if (Number.isNaN(id)) miss()
          return { id }
        },
        build({ id }) {
          return `/people/${id}`
        },
      }

      it('excludes aliasOf records from name map', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        expect(resolver.getRoute('users')).toBe(original)
      })

      it('resolves alias path to the original route name', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        expect(resolver.resolve({ path: '/people' })).toMatchObject({
          name: 'users',
          path: '/people',
        })
      })

      it('resolves by name using original path, not alias', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        expect(resolver.resolve({ name: 'users', params: {} })).toMatchObject({
          name: 'users',
          path: '/users',
        })
      })

      it('original path still resolves normally', () => {
        const original: EXPERIMENTAL_ResolverRecord_Matchable = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        const result = resolver.resolve({ path: '/users' })
        expect(result.name).toBe('users')
        expect(result.matched[0].aliasOf).toBeUndefined()
      })

      it('matched array entry has aliasOf pointing to original', () => {
        const original: EXPERIMENTAL_ResolverRecord_Matchable = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        const result = resolver.resolve({ path: '/people' })
        expect(result.matched).toHaveLength(1)
        expect(result.matched[0].aliasOf).toBe(original)
      })

      it('alias with dynamic params resolves correctly', () => {
        const original = {
          name: 'user-detail',
          path: USER_ID_PATH_PATTERN_MATCHER,
        }
        const alias = {
          name: 'user-detail',
          path: PEOPLE_ID_PATH_PATTERN_MATCHER,
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])

        expect(resolver.resolve({ path: '/people/42' })).toMatchObject({
          name: 'user-detail',
          params: { id: 42 },
          path: '/people/42',
        })
      })

      it('supports multiple aliases', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias1 = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const alias2 = {
          name: 'users',
          path: new MatcherPatternPathStatic('/members'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias1, alias2])

        expect(resolver.resolve({ path: '/people' })).toMatchObject({
          name: 'users',
        })
        expect(resolver.resolve({ path: '/members' })).toMatchObject({
          name: 'users',
        })
      })

      it('keeps the alias record for relative locations', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])
        const current = resolver.resolve('/people')

        const result = resolver.resolve({ query: { a: ['1'] } }, current)
        expect(result).toMatchObject({
          name: 'users',
          fullPath: '/people?a=1',
        })
        expect(result.matched[0]).toBe(alias)
      })

      it('uses the original record for named locations from an alias', () => {
        const original = {
          name: 'users',
          path: new MatcherPatternPathStatic('/users'),
        }
        const alias = {
          name: 'users',
          path: new MatcherPatternPathStatic('/people'),
          aliasOf: original,
        }
        const resolver = createFixedResolver([original, alias])
        const current = resolver.resolve('/people')

        const result = resolver.resolve({ name: 'users', params: {} }, current)
        expect(result.fullPath).toBe('/users')
        expect(result.matched[0]).toBe(original)
      })

      it('child alias resolves with parent in matched', () => {
        const parent: EXPERIMENTAL_ResolverRecord_Matchable = {
          name: 'parent',
          path: new MatcherPatternPathStatic('/parent'),
        }
        const child: EXPERIMENTAL_ResolverRecord_Matchable = {
          name: 'child',
          path: new MatcherPatternPathStatic('/child'),
          parent,
        }
        const childAlias = {
          name: 'child',
          path: new MatcherPatternPathStatic('/child-alias'),
          parent,
          aliasOf: child,
        }
        const resolver = createFixedResolver([parent, child, childAlias])

        const result = resolver.resolve({ path: '/child-alias' })
        expect(result.matched).toHaveLength(2)
        expect(result.matched[0]).toBe(parent)
        expect(result.matched[1].aliasOf).toBe(child)
      })
    })
  })

  describe('matcher misses', () => {
    mockWarn()

    const FALLBACK = {
      name: 'fallback',
      path: new MatcherPatternPathStar(),
    } satisfies EXPERIMENTAL_ResolverRecord_Matchable

    it('skips a record whose path matcher returns null', () => {
      const resolver = createFixedResolver([
        { name: 'never', path: { match: () => null, build: () => '/' } },
        FALLBACK,
      ])
      expect(resolver.resolve('/a').name).toBe('fallback')
    })

    it('skips a record whose matcher throws a MatchMiss without warning', () => {
      const resolver = createFixedResolver([
        {
          name: 'miss',
          path: { match: () => miss('nope'), build: () => '/' },
        },
        FALLBACK,
      ])
      expect(resolver.resolve('/a').name).toBe('fallback')
    })

    it('skips a record whose matcher throws an error and warns in dev', () => {
      const resolver = createFixedResolver([
        {
          name: 'broken',
          path: {
            match: () => {
              throw new TypeError('bug in matcher')
            },
            build: () => '/',
          },
        },
        FALLBACK,
      ])
      expect(resolver.resolve('/a').name).toBe('fallback')
      expect('VUE_ROUTER_R0126').toHaveBeenWarnedTimes(1)
      expect('"/a" against the route "broken"').toHaveBeenWarned()
    })

    it('skips a record when a required query param is missing', () => {
      const resolver = createFixedResolver([
        {
          name: 'search',
          path: new MatcherPatternPathStatic('/search'),
          query: [
            new MatcherPatternQueryParam(
              'q',
              'q',
              'value',
              undefined,
              undefined,
              true
            ),
          ],
        },
        FALLBACK,
      ])
      expect(resolver.resolve('/search').name).toBe('fallback')
      expect(resolver.resolve('/search?q=a')).toMatchObject({
        name: 'search',
        params: { q: 'a' },
      })
    })

    it('warns in dev when a named location matcher throws an error', () => {
      const resolver = createFixedResolver([
        {
          name: 'broken',
          path: {
            match: () => {
              throw new TypeError('bug in matcher')
            },
            build: () => '/',
          },
        },
      ])
      expect(() =>
        resolver.resolve({ name: 'broken', params: {} })
      ).toThrowError('Invalid params for "broken"')
      expect('VUE_ROUTER_R0126').toHaveBeenWarnedTimes(1)
      expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(1)
    })
  })

  describe('hash', () => {
    mockWarn()

    it('warns when a hash does not start with "#"', () => {
      const resolver = createFixedResolver([
        { name: 'home', path: new MatcherPatternPathStatic('/') },
      ])
      resolver.resolve({ name: 'home', params: {}, hash: 'top' })
      expect('VUE_ROUTER_R0007').toHaveBeenWarned()
    })
  })
})
