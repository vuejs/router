/**
 * @vitest-environment happy-dom
 */
/**
 * Experimental Router Test Suite
 *
 * This file adapts the original router.spec.ts tests for the experimental router implementation.
 * The experimental router differs significantly from the original:
 *
 * KEY DIFFERENCES:
 * - No dynamic routing: Cannot add/remove routes at runtime
 * - Resolver-based: Uses createFixedResolver() instead of routes array
 * - Pattern-based matching: Uses MatcherPatternPath instances for route matching
 * - Parent-based hierarchy: Uses 'parent' property instead of 'children'
 * - Redirects handled at the router level: the resolver knows nothing about them
 * - Different param handling: May not cast/validate params the same way
 *
 * TEST ADAPTATIONS:
 * - ✅ Core navigation (push, replace, go, back, forward)
 * - ✅ Route resolution for string paths
 * - ✅ Navigation guards (beforeEach, beforeResolve, afterEach)
 * - ✅ History integration and scroll behavior
 * - ✅ Error handling and navigation failures
 * - ✅ Meta field merging from parent to child
 * - ❌ Dynamic routing (addRoute, removeRoute, hasRoute)
 * - ❌ Aliases (not implemented in experimental router)
 * - ✅ Redirects (record redirect, chained, function form, query/hash/params handling)
 * - ✅ Complex object-based resolve (may work differently)
 * - ❌ beforeEnter guards (not implemented)
 * - ✅ Param validation/casting (works differently)
 */

import { computed, defineComponent, effectScope, h } from 'vue'
import { mount } from '@vue/test-utils'
import { RouterView } from '../RouterView'
import type { RouteComponent } from '../types'
import {
  experimental_createRouter,
  createFixedResolver,
  MatcherPatternPathStatic,
  MatcherPatternPathDynamic,
  type EXPERIMENTAL_RouteRecord_Matchable,
  type EXPERIMENTAL_RouterOptions,
  normalizeRouteRecord,
} from './index'
import type { RouteLocationRaw } from '../index'
import {
  createMemoryHistory,
  createWebHistory,
  createWebHashHistory,
  loadRouteLocation,
} from '../index'
import { isNavigationFailure, NavigationFailureType } from '../errors'
import { components, tick, nextNavigation } from '../../__tests__/utils'
import { START_LOCATION_NORMALIZED } from '../location'
import {
  vi,
  describe,
  expect,
  it,
  beforeAll,
  afterAll,
  beforeEach,
} from 'vitest'
import type { MockInstance } from 'vitest'
import { mockWarn } from '../../__tests__/vitest-mock-warn'

const parentRecord = normalizeRouteRecord({
  name: 'parent',
  path: new MatcherPatternPathStatic('/parent'),
  components: { default: components.Foo },
  meta: { fromParent: 'foo' },
})

const childRawRecord: EXPERIMENTAL_RouteRecord_Matchable = {
  name: 'parent-child',
  path: new MatcherPatternPathStatic('/parent/child'),
  components: { default: components.Foo },
  meta: { fromChild: 'bar' },
  parent: parentRecord,
}

// NOTE: this redirect is not needed, the router should match by default the child
// and it's better to simply not name the route to make it non matchable with
// the new router
const parentWithRedirectRecord = normalizeRouteRecord({
  name: 'parent-with-redirect',
  path: new MatcherPatternPathStatic('/parent-with-redirect'),
  redirect: { name: 'child-for-redirect' },
})

const childDefaultRawRecord: EXPERIMENTAL_RouteRecord_Matchable = {
  name: 'child-for-redirect',
  path: new MatcherPatternPathStatic('/parent-with-redirect'),
  components: { default: components.Foo },
  meta: { fromParent: 'foo' },
  parent: parentWithRedirectRecord,
}

const aliasRecordOriginal = normalizeRouteRecord({
  // path: '/basic',
  // alias: '/basic-alias',
  name: Symbol('basic-alias'),
  path: new MatcherPatternPathStatic('/basic'),
  components: { default: components.Foo },
})
const aliasRecord = normalizeRouteRecord({
  ...aliasRecordOriginal,
  path: new MatcherPatternPathStatic('/basic-alias'),
  aliasOf: aliasRecordOriginal,
})

const aliasParentRecord = normalizeRouteRecord({
  name: Symbol('aliases'),
  path: new MatcherPatternPathStatic('/aliases'),
  // alias: ['/aliases1', '/aliases2'],
  components: { default: components.Nested },
})

const aliasChildOneRecord = normalizeRouteRecord({
  name: Symbol('one'),
  path: new MatcherPatternPathStatic('/aliases/one'),
  // alias: ['o', 'o2'],
  components: { default: components.Foo },
  parent: aliasParentRecord,
})

const aliasChildTwoRawRecord: EXPERIMENTAL_RouteRecord_Matchable = {
  name: Symbol('two'),
  path: new MatcherPatternPathStatic('/aliases/one/two'),
  // alias: ['t', 't2'],
  components: { default: components.Bar },
  parent: aliasChildOneRecord,
}

// Create all route records
const routeRecords: EXPERIMENTAL_RouteRecord_Matchable[] = [
  {
    name: 'home',
    path: new MatcherPatternPathStatic('/'),
    components: { default: components.Home },
  },
  {
    name: 'home-redirect',
    path: new MatcherPatternPathStatic('/home'),
    redirect: { name: 'home' },
  },
  {
    name: 'param-redirect',
    path: new MatcherPatternPathStatic('/param-redirect'),
    redirect: { name: 'Param' },
  },
  {
    name: 'relative-object-redirect',
    path: new MatcherPatternPathStatic('/redirect/relative-object'),
    redirect: { query: { a: '1' } },
  },
  {
    name: 'relative-string-redirect',
    path: new MatcherPatternPathStatic('/redirect/relative-string'),
    redirect: 'target',
  },
  {
    name: 'home-before',
    path: new MatcherPatternPathStatic('/home-before'),
    components: { default: components.Home },
    // TODO: add as deprecated feature + helpers that allow to check from, updating, leaving records
    // beforeEnter: (to, from) => {
    //   return { name: 'home' }
    // },
  },

  {
    name: 'search',
    path: new MatcherPatternPathStatic('/search'),
    components: { default: components.Home },
  },

  {
    name: Symbol('to-foo'),
    path: new MatcherPatternPathStatic('/to-foo'),
    redirect: to => ({
      path: '/foo',
      query: to.query,
      hash: to.hash,
    }),
  },
  {
    name: Symbol('to-foo2'),
    path: new MatcherPatternPathStatic('/to-foo2'),
    redirect: '/to-foo',
  },
  {
    path: new MatcherPatternPathStatic('/to-foo-query'),
    name: Symbol('to-foo-query'),
    redirect: '/foo?a=2#b',
  },

  {
    name: Symbol('to-p'),
    path: new MatcherPatternPathDynamic(/^\/to-p\/([^/]+)$/, { p: [] }, [
      'to-p',
      1,
    ]),
    redirect: to => ({
      name: 'Param',
      params: to.params,
      query: to.query,
      hash: to.hash,
    }),
  },
  {
    name: 'Foo',
    path: new MatcherPatternPathStatic('/foo'),
    components: { default: components.Foo },
  },
  {
    name: 'Param',
    path: new MatcherPatternPathDynamic(/^\/p\/([^/]+)$/, { p: [{}] }, [
      'p',
      1,
    ]),
    components: { default: components.Bar },
  },

  {
    name: 'optional',
    path: new MatcherPatternPathDynamic(
      /^\/optional(?:\/([^/]+))?$/,
      { p: [undefined, false, true] },
      ['optional', 1]
    ),
    components: { default: components.Bar },
  },
  {
    name: 'repeat',
    path: new MatcherPatternPathDynamic(/^\/repeat\/(.+)$/, { r: [{}, true] }, [
      'repeat',
      0,
    ]),
    components: { default: components.Bar },
  },
  {
    name: 'before-leave',
    path: new MatcherPatternPathStatic('/before-leave'),
    components: { default: components.BeforeLeave },
  },

  childRawRecord,
  parentRecord,

  childDefaultRawRecord,
  parentWithRedirectRecord,

  {
    name: 'param-with-slashes',
    path: new MatcherPatternPathDynamic(
      // https://github.com/vuejs/router/issues/1638
      // we should be able to keep slashes in params
      /^\/(lang\/(en|fr))$/i,
      { p: [] },
      [0]
    ),
    components: { default: components.Foo },
  },
  {
    name: 'mixed-param-with-slashes',
    path: new MatcherPatternPathDynamic(
      // same as above but with multiple params, some encoded, other not
      /^\/(lang\/(en|fr))$/i,
      { p: [] },
      [0]
    ),
    components: { default: components.Foo },
  },

  {
    // path: '/redirect-with-param/:p',
    name: Symbol('redirect-with-param'),
    path: new MatcherPatternPathDynamic(
      /^\/redirect-with-param\/([^/]+)$/,
      { p: [] },
      ['redirect-with-param', 1]
    ),
    redirect: () => `/`,
  },
  {
    name: Symbol('inc-query-hash'),
    // path: '/inc-query-hash',
    path: new MatcherPatternPathStatic('/inc-query-hash'),
    redirect: to => ({
      name: 'Foo',
      query: { n: [(to.query.n as string[])[0] + '-2'] },
      hash: to.hash + '-2',
    }),
  },

  // aliases
  aliasRecordOriginal,
  aliasRecord,

  aliasChildOneRecord,
  aliasChildTwoRawRecord,

  {
    name: 'catch-all',
    path: new MatcherPatternPathDynamic(
      /^\/(.*)$/i,
      { pathMatch: [] },
      [0],
      null
    ),
    components: { default: components.Home },
  },
]

const experimentalRoutes = routeRecords.map(record =>
  'mods' in record
    ? // avoid double normalizing to keep same references
      (record as ReturnType<typeof normalizeRouteRecord>)
    : normalizeRouteRecord(record)
)

async function newRouter(
  options: Partial<Omit<EXPERIMENTAL_RouterOptions, 'resolver'>> & {
    resolver?: any
  } = {}
) {
  const history = options.history || createMemoryHistory()
  const resolver = options.resolver || createFixedResolver(experimentalRoutes)
  const router = experimental_createRouter({ history, resolver, ...options })
  await router.push('/')

  return { history, router, resolver }
}

describe('Experimental Router', () => {
  mockWarn()

  it('starts at START_LOCATION', () => {
    const history = createMemoryHistory()
    const resolver = createFixedResolver(experimentalRoutes)
    const router = experimental_createRouter({ history, resolver })
    expect(router.currentRoute.value).toEqual(START_LOCATION_NORMALIZED)
  })

  it('calls history.push with router.push', async () => {
    const { router, history } = await newRouter()
    vi.spyOn(history, 'push')
    await router.push('/foo')
    expect(history.push).toHaveBeenCalledTimes(1)
    expect(history.push).toHaveBeenCalledWith('/foo', undefined)
  })

  it('calls history.replace with router.replace', async () => {
    const history = createMemoryHistory()
    const { router } = await newRouter({ history })
    vi.spyOn(history, 'replace')
    await router.replace('/foo')
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/foo')
  })

  it('parses query and hash with router.replace', async () => {
    const history = createMemoryHistory()
    const { router } = await newRouter({ history })
    vi.spyOn(history, 'replace')
    await router.replace('/foo?q=2#a')
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/foo?q=2#a')
  })

  it('replaces if a guard redirects', async () => {
    const history = createMemoryHistory()
    const { router } = await newRouter({ history })
    // move somewhere else
    await router.push('/search')
    vi.spyOn(history, 'replace')
    vi.spyOn(history, 'push')
    router.beforeEach(to => {
      if (to.fullPath !== '/') return '/'
      return
    })
    await router.replace('/home-before')
    expect(history.push).toHaveBeenCalledTimes(0)
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/')
  })

  it('replaces if a guard redirect replaces', async () => {
    const history = createMemoryHistory()
    const { router } = await newRouter({ history })
    // move somewhere else
    router.beforeEach(to => {
      if (to.name !== 'Foo') {
        return { name: 'Foo', replace: true }
      }
      return // no warn
    })
    vi.spyOn(history, 'replace')
    vi.spyOn(history, 'push')
    await router.push('/search')
    expect(history.location).toBe('/foo')
    expect(history.push).toHaveBeenCalledTimes(0)
    expect(history.replace).toHaveBeenCalledTimes(1)
  })

  it.skip('allows to customize parseQuery', async () => {})

  it.skip('allows to customize stringifyQuery', async () => {})

  it('creates an empty query with no query', async () => {
    const stringifyQuery = vi.fn(_ => '')
    const { router } = await newRouter({ stringifyQuery })
    const to = router.resolve({ path: '/', hash: '#a' })
    expect(stringifyQuery).not.toHaveBeenCalled()
    expect(to.query).toEqual({})
  })

  it('merges meta properties from parent to child', async () => {
    const { router } = await newRouter()
    expect(router.resolve('/parent')).toMatchObject({
      meta: { fromParent: 'foo' },
    })
    expect(router.resolve('/parent/child')).toMatchObject({
      meta: { fromParent: 'foo', fromChild: 'bar' },
    })
  })

  it('merges meta properties from component-less route records', async () => {
    // Create routes that match the original test pattern more closely
    const appMainRecord = normalizeRouteRecord({
      name: 'app-main',
      path: new MatcherPatternPathStatic('/app'),
      components: { default: components.Foo },
      meta: { parent: true, child: true },
    })

    const appNestedRecord = normalizeRouteRecord({
      name: 'app-nested',
      path: new MatcherPatternPathStatic('/app/nested/a/b'),
      components: { default: components.Foo },
      meta: { parent: true },
    })

    const routes = [appMainRecord, appNestedRecord]
    const resolver = createFixedResolver(routes)
    const router = experimental_createRouter({
      history: createMemoryHistory(),
      resolver,
    })

    expect(router.resolve('/app')).toMatchObject({
      meta: { parent: true, child: true },
    })
    expect(router.resolve('/app/nested/a/b')).toMatchObject({
      meta: { parent: true },
    })
  })

  it('can do initial navigation to /', async () => {
    const homeRecord = normalizeRouteRecord({
      name: 'home',
      path: new MatcherPatternPathStatic('/'),
      components: { default: components.Home },
    })
    const resolver = createFixedResolver([homeRecord])
    const router = experimental_createRouter({
      history: createMemoryHistory(),
      resolver,
    })
    expect(router.currentRoute.value).toBe(START_LOCATION_NORMALIZED)
    await router.push('/')
    expect(router.currentRoute.value).not.toBe(START_LOCATION_NORMALIZED)
  })

  it('resolves hash history as a relative hash link', async () => {
    let history = createWebHashHistory()
    let { router } = await newRouter({ history })
    expect(router.resolve('/foo?bar=baz#hey')).toMatchObject({
      fullPath: '/foo?bar=baz#hey',
      href: '#/foo?bar=baz#hey',
    })
    history = createWebHashHistory('/with/base/')
    ;({ router } = await newRouter({ history }))
    expect(router.resolve('/foo?bar=baz#hey')).toMatchObject({
      fullPath: '/foo?bar=baz#hey',
      href: '#/foo?bar=baz#hey',
    })
  })

  it('can pass replace option to push', async () => {
    const { router, history } = await newRouter()
    vi.spyOn(history, 'replace')
    await router.push({ path: '/foo', replace: true })
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/foo')
  })

  it('can replaces current location with a string location', async () => {
    const { router, history } = await newRouter()
    vi.spyOn(history, 'replace')
    await router.replace('/foo')
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/foo')
  })

  it('can replaces current location with an object location', async () => {
    const { router, history } = await newRouter()
    vi.spyOn(history, 'replace')
    await router.replace({ path: '/foo' })
    expect(history.replace).toHaveBeenCalledTimes(1)
    expect(history.location).toBe('/foo')
  })

  it('navigates if the location does not exist', async () => {
    const homeOnlyRoutes = [experimentalRoutes.find(r => r.name === 'home')!]
    const resolver = createFixedResolver(homeOnlyRoutes)
    const { router } = await newRouter({ resolver })
    const spy = vi.fn((_to, _from) => {})
    router.beforeEach(spy)
    await router.push('/idontexist')
    expect(spy).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value).toMatchObject({ matched: [] })
    spy.mockClear()
    await router.push('/me-neither')
    expect(router.currentRoute.value).toMatchObject({ matched: [] })
    expect(spy).toHaveBeenCalledTimes(1)
    expect('VUE_ROUTER_R0004').toHaveBeenWarnedTimes(2)
  })

  it('casts number params to string', async () => {
    const { router } = await newRouter()
    await router.push({ name: 'Param', params: { p: 0 } })
    expect(router.currentRoute.value).toMatchObject({ params: { p: '0' } })
  })

  it('handles undefined path in relative navigations', async () => {
    const { router } = await newRouter()
    await router.push({ name: 'Param', params: { p: 'a' } })

    const route1 = router.resolve(
      {
        path: undefined,
        params: { p: 'b' },
      },
      router.currentRoute.value
    )
    expect(route1.params).toEqual({ p: 'b' })
    expect(route1.path).toBe('/p/b')
  })

  it('can pass an optional param', async () => {
    const { router } = await newRouter()
    expect(
      router.resolve({ name: 'optional', params: { p: 'a' } })
    ).toHaveProperty('params', {
      p: 'a',
    })
  })

  it('removes optional params when current location has it', async () => {
    const { router } = await newRouter()

    await router.push({ name: 'optional', params: { p: 'a' } })
    await router.push({ name: 'optional', params: { p: null } })
    expect(router.currentRoute.value.params).toEqual({ p: null })

    await router.push({ name: 'optional', params: { p: 'a' } })
    await router.push({ name: 'optional', params: { p: undefined } })
    expect(router.currentRoute.value.params).toEqual({ p: null })

    await router.push({ name: 'optional', params: { p: 'a' } })
    await router.push({ name: 'optional', params: {} })
    expect(router.currentRoute.value.params).toEqual({ p: null })
    expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(1)
  })

  it.each([null, undefined, ''])(
    'removes an optional param with %s on relative navigation',
    async p => {
      const { router, history } = await newRouter()
      await router.push({ name: 'optional', params: { p: 'a' } })
      const current = router.currentRoute.value

      expect(router.resolve({ params: {} }, current)).toMatchObject({
        path: '/optional/a',
        params: { p: 'a' },
      })

      const relative = router.resolve({ params: { p } }, current)
      const named = router.resolve({ name: 'optional', params: { p } })
      expect(relative).toMatchObject({
        name: named.name,
        path: '/optional',
        fullPath: named.fullPath,
        params: { p: null },
      })
      expect(current.params).toEqual({ p: 'a' })

      await router.push(relative)
      expect(router.currentRoute.value).toMatchObject({
        name: 'optional',
        path: '/optional',
        params: { p: null },
      })
      expect(history.location).toBe('/optional')
      if (p !== null) expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(2)
    }
  )

  it('keeps consistent optional null param value', async () => {
    const { router } = await newRouter()
    expect(
      router.resolve({ name: 'optional', params: { p: '' } })
    ).toHaveProperty('params', {
      p: null,
    })
    expect(
      router.resolve({ name: 'optional', params: { p: null } })
    ).toHaveProperty('params', {
      p: null,
    })
    expect(router.resolve({ name: 'optional', params: {} })).toHaveProperty(
      'params',
      { p: null }
    )
    expect(router.resolve({ name: 'optional' })).toHaveProperty('params', {
      p: null,
    })
    expect(router.resolve('/optional').params).toEqual({ p: null })
    expect('VUE_ROUTER_R0122').toHaveBeenWarnedTimes(1)
  })

  it('does not fail for missing optional params', async () => {
    const { router } = await newRouter()
    expect(
      router.resolve({
        name: 'optional',
        params: {},
      })
    ).toHaveProperty('name', 'optional')

    expect(router.resolve({ name: 'optional' })).toHaveProperty(
      'name',
      'optional'
    )
  })

  it('navigates to same route record but different query', async () => {
    const { router } = await newRouter()
    await router.push('/?q=1')
    expect(router.currentRoute.value.query).toEqual({ q: ['1'] })
    await router.push('/?q=2')
    expect(router.currentRoute.value.query).toEqual({ q: ['2'] })
  })

  it('warns when a raw query value is not an array', async () => {
    const { router } = await newRouter()
    await router.push({ path: '/', query: { a: '1', b: 2, c: null } })
    expect(router.currentRoute.value.query).toEqual({
      a: ['1'],
      b: ['2'],
      c: [null],
    })
    expect('VUE_ROUTER_D0002').toHaveBeenWarnedTimes(3)
  })

  it('does not warn with array or undefined raw query values', async () => {
    const { router } = await newRouter()
    await router.push({ path: '/', query: { a: ['1', 2, null], b: undefined } })
    expect(router.currentRoute.value.query).toEqual({ a: ['1', '2', null] })
    await router.push('/?q=1&q')
    expect(router.currentRoute.value.query).toEqual({ q: ['1', null] })
  })

  it.each([
    { value: [], query: {}, fullPath: '/' },
    { value: undefined, query: {}, fullPath: '/' },
    { value: [null], query: { a: [null] }, fullPath: '/?a' },
  ])(
    'resolves query $value consistently with its fullPath',
    async ({ value, query, fullPath }) => {
      const { router } = await newRouter()
      await router.push('/?a=1')

      const resolved = router.resolve({ query: { a: value } })
      expect(resolved.query).toEqual(query)
      expect(resolved).toMatchObject({
        fullPath,
        href: fullPath,
      })
      expect(router.resolve(resolved.fullPath)).toEqual(resolved)
    }
  )

  it('treats an empty array query value as a missing key', async () => {
    const { router } = await newRouter()
    await router.push('/')
    const failure = await router.push({ path: '/', query: { a: [] } })
    expect(isNavigationFailure(failure, NavigationFailureType.duplicated)).toBe(
      true
    )
  })

  it('navigates to same route record but different hash', async () => {
    const { router } = await newRouter()
    await router.push('/#one')
    expect(router.currentRoute.value.hash).toBe('#one')
    await router.push('/#two')
    expect(router.currentRoute.value.hash).toBe('#two')
  })

  it('never decodes nor double-encodes a percent-encoded hash', async () => {
    const { router } = await newRouter()
    // object push keeps pre-encoded sequences as they are, like url.hash
    await router.push({ path: '/', hash: '#%26' })
    expect(router.currentRoute.value.hash).toBe('#%26')
    expect(router.currentRoute.value.fullPath).toBe('/#%26')
    // string push (what happens on reload) keeps the hash as it is
    await router.push('/#%2526')
    expect(router.currentRoute.value.hash).toBe('#%2526')
    expect(router.currentRoute.value.fullPath).toBe('/#%2526')
  })

  // https://github.com/nuxt/nuxt/issues/32774
  it('keeps an encoded hash when re-resolving a resolved route', async () => {
    const { router } = await newRouter()
    const resolved = router.resolve('/#a=1%26b=2')
    expect(resolved.hash).toBe('#a=1%26b=2')
    expect(resolved.fullPath).toBe('/#a=1%26b=2')
    await router.replace({ ...resolved, force: true })
    expect(router.currentRoute.value.hash).toBe('#a=1%26b=2')
    expect(router.currentRoute.value.fullPath).toBe('/#a=1%26b=2')
  })

  it('throws if required params are missing', async () => {
    const { router } = await newRouter()
    expect(() => router.resolve({ name: 'Param', params: {} })).toThrowError()
    expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(1)
    expect(() =>
      router.resolve({ name: 'Param', params: { p: 'po' } })
    ).not.toThrow()
  })

  it('throws if required repeated params are missing', async () => {
    const { router } = await newRouter()
    expect(() => router.resolve({ name: 'repeat', params: {} })).toThrowError()
    expect(() =>
      router.resolve({ name: 'repeat', params: { r: [] } })
    ).toThrowError()
    expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(1)
    expect('VUE_ROUTER_R0124').toHaveBeenWarnedTimes(1)
    expect(() =>
      router.resolve({ name: 'repeat', params: { r: ['a'] } })
    ).not.toThrow()
  })

  it('fails with arrays for non repeatable params', async () => {
    const { router } = await newRouter()
    expect(() =>
      router.resolve({ name: 'Param', params: { p: [] } })
    ).toThrowError()
    expect(() =>
      router.resolve({ name: 'optional', params: { p: ['a', 'b'] } })
    ).toThrowError()
    expect('VUE_ROUTER_R0124').not.toHaveBeenWarned()
    expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(1)
  })

  it('can redirect to a star route when encoding the param', () => {
    const testCatchAllMatcher = new MatcherPatternPathDynamic(
      /^\/(.*)$/,
      { pathMatch: [{}, true] },
      [0]
    )
    const catchAllRecord = normalizeRouteRecord({
      name: 'notfound',
      path: testCatchAllMatcher,
      components: { default: components.Home },
    })
    const resolver = createFixedResolver([catchAllRecord])
    const router = experimental_createRouter({
      history: createMemoryHistory(),
      resolver,
    })
    let path = 'not/found%2Fha'
    let href = '/' + path
    expect(router.resolve(href)).toMatchObject({
      name: 'notfound',
      fullPath: href,
      path: href,
      href: href,
    })
    expect(
      router.resolve({
        name: 'notfound',
        params: {
          pathMatch: path
            .split('/')
            // we need to provide the value unencoded
            .map(segment => segment.replace('%2F', '/')),
        },
      })
    ).toMatchObject({
      name: 'notfound',
      fullPath: href,
      path: href,
      href: href,
    })
  })

  it('keeps slashes in star params', async () => {
    const { router } = await newRouter()

    expect(
      router.resolve({
        name: 'catch-all',
        params: { pathMatch: 'some/path/with/slashes' },
        query: { a: ['1'] },
        hash: '#hash',
      })
    ).toMatchObject({
      fullPath: '/some/path/with/slashes?a=1#hash',
      path: '/some/path/with/slashes',
      query: { a: ['1'] },
      hash: '#hash',
    })
  })

  it('keeps slashes in catch-all params when replacing the hash', async () => {
    const { router } = await newRouter()

    await router.push('/some/path/with/slashes')
    await router.replace({
      name: 'catch-all',
      params: router.currentRoute.value.params,
      hash: '#something',
    })

    expect(router.currentRoute.value.fullPath).toBe(
      '/some/path/with/slashes#something'
    )
    expect(router.currentRoute.value.path).toBe('/some/path/with/slashes')
  })

  it('keeps slashes in params containing slashes', async () => {
    const { router } = await newRouter()

    expect(
      router.resolve({ name: 'param-with-slashes', params: { p: 'lang/en' } })
    ).toMatchObject({
      fullPath: '/lang/en',
      path: '/lang/en',
      params: { p: 'lang/en' },
    })

    expect(() =>
      router.resolve({ name: 'param-with-slashes', params: { p: 'lang/es' } })
    ).toThrowError()
    expect(() =>
      router.resolve({
        name: 'param-with-slashes',
        params: { p: 'lang/fr/nope' },
      })
    ).toThrowError()
    expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(2)
    // NOTE: this version of the matcher is not strict on the trailing slash
    expect(
      router.resolve({
        name: 'param-with-slashes',
        params: { p: 'lang/fr/' },
      })
    ).toMatchObject({
      fullPath: '/lang/fr',
      path: '/lang/fr',
      params: { p: 'lang/fr' },
    })
  })

  it('can pass a currentLocation to resolve', async () => {
    const { router } = await newRouter()
    expect(
      router.resolve(
        { params: { p: 1 } },
        await loadRouteLocation(
          router.resolve({ name: 'Param', params: { p: 2 } })
        )
      )
    ).toMatchObject({
      name: 'Param',
      params: { p: '1' },
    })
  })

  it('resolves a relative location against a passed currentLocation', async () => {
    const { router } = await newRouter()
    const current = await loadRouteLocation(router.resolve('/parent/child'))
    expect(router.resolve('child', current).path).toBe('/parent/child')
    // the explicit currentLocation takes precedence over the current route
    await router.push('/foo')
    expect(router.resolve('child', current).path).toBe('/parent/child')
  })

  it('resolves relative string locations', async () => {
    const { router } = await newRouter()
    await router.push('/users/posva')
    await router.push('add')
    expect(router.currentRoute.value.path).toBe('/users/add')
    await router.push('/users/posva')
    await router.push('./add')
    expect(router.currentRoute.value.path).toBe('/users/add')
  })

  describe('relative object locations', () => {
    // without a current location, these crash in production
    it('resolves query, params and hash without a current location argument', async () => {
      const { router } = await newRouter()
      await router.push('/p/1?a=1#h')
      expect(router.resolve({ query: { b: ['2'] } })).toMatchObject({
        name: 'Param',
        fullPath: '/p/1?a=1&b=2#h',
      })
      expect(router.resolve({ params: { p: '2' } })).toMatchObject({
        name: 'Param',
        fullPath: '/p/2?a=1#h',
      })
      expect(router.resolve({ hash: '#x' })).toMatchObject({
        name: 'Param',
        fullPath: '/p/1?a=1#x',
      })
      expect('Cannot resolve relative location').not.toHaveBeenWarned()
    })

    it('pushes a query against the current route', async () => {
      const { router, history } = await newRouter()
      await router.push('/search?q=vue#results')
      await router.push({ query: { page: ['2'] } })
      expect(router.currentRoute.value).toMatchObject({
        name: 'search',
        fullPath: '/search?q=vue&page=2#results',
      })
      expect(history.location).toBe('/search?q=vue&page=2#results')
      expect('Cannot resolve relative location').not.toHaveBeenWarned()
    })

    it('replaces with params against the current route', async () => {
      const { router, history } = await newRouter()
      await router.push('/p/1?a=1')
      await router.replace({ params: { p: '2' } })
      expect(router.currentRoute.value).toMatchObject({
        name: 'Param',
        params: { p: '2' },
        fullPath: '/p/2?a=1',
      })
      expect(history.location).toBe('/p/2?a=1')
      expect('Cannot resolve relative location').not.toHaveBeenWarned()
    })

    it('pushes a hash against the current route', async () => {
      const { router } = await newRouter()
      await router.push('/foo?a=1#old')
      await router.push({ hash: '#new' })
      expect(router.currentRoute.value.fullPath).toBe('/foo?a=1#new')
      expect('Cannot resolve relative location').not.toHaveBeenWarned()
    })

    it('replaces the whole query with a named location', async () => {
      const { router } = await newRouter()
      await router.push('/search?q=vue#results')
      const route = router.currentRoute.value
      await router.push({
        name: route.name,
        params: route.params,
        query: { page: ['2'] },
      })
      expect(router.currentRoute.value.fullPath).toBe('/search?page=2')
    })

    it('resolves a relative path against the current route', async () => {
      const { router } = await newRouter()
      await router.push('/users/posva')
      expect(router.resolve({ path: 'add' }).path).toBe('/users/add')
      expect(router.resolve({ path: '../add' }).path).toBe('/add')
    })

    it('uses a passed currentLocation over the current route', async () => {
      const { router } = await newRouter()
      const current = await loadRouteLocation(router.resolve('/p/1?a=1'))
      await router.push('/foo')
      expect(router.resolve({ query: { b: ['2'] } }, current).fullPath).toBe(
        '/p/1?a=1&b=2'
      )
    })

    it('re-runs a computed on navigation', async () => {
      const { router } = await newRouter()
      const scope = effectScope()
      const route = scope.run(() =>
        computed(() => router.resolve({ query: { page: ['2'] } }))
      )!
      expect(route.value.fullPath).toBe('/?page=2')
      await router.push('/search?q=vue')
      expect(route.value.fullPath).toBe('/search?q=vue&page=2')
      scope.stop()
    })

    it('warns before the initial navigation', () => {
      const router = experimental_createRouter({
        history: createMemoryHistory(),
        resolver: createFixedResolver(experimentalRoutes),
      })
      expect(router.resolve({ query: { page: ['2'] } }).matched).toEqual([])
      expect('VUE_ROUTER_R0130').toHaveBeenWarnedTimes(1)
      expect('VUE_ROUTER_R0129').toHaveBeenWarnedTimes(1)
      expect('Cannot resolve a relative location').toHaveBeenWarned()
      expect('\nLocation: {\n  "query"').toHaveBeenWarned()
    })

    it('does not warn before the initial navigation for absolute locations', () => {
      const router = experimental_createRouter({
        history: createMemoryHistory(),
        resolver: createFixedResolver(experimentalRoutes),
      })
      router.resolve({ path: '/search' })
      router.resolve({ name: 'search' })
      expect('VUE_ROUTER_R0130').not.toHaveBeenWarned()
    })

    it('warns when the current route does not match', async () => {
      const { router } = await newRouter({
        resolver: createFixedResolver(
          experimentalRoutes.filter(record => record.name !== 'catch-all')
        ),
      })
      await router.push('/does-not-exist')
      expect(router.currentRoute.value.matched).toEqual([])
      expect(router.resolve({ query: { page: ['2'] } }).matched).toEqual([])
      expect('VUE_ROUTER_R0129').toHaveBeenWarnedTimes(1)
      expect('VUE_ROUTER_R0130').not.toHaveBeenWarned()
      expect('VUE_ROUTER_R0004').toHaveBeenWarned()
    })
  })

  it('resolves parent relative string locations', async () => {
    const { router } = await newRouter()
    await router.push('/users/posva')
    await router.push('../add')
    expect(router.currentRoute.value.path).toBe('/add')
    await router.push('/users/posva')
    await router.push('../../../add')
    expect(router.currentRoute.value.path).toBe('/add')
    await router.push('/users/posva')
    await router.push('../')
    expect(router.currentRoute.value.path).toBe('/')
  })

  describe('resolve reactivity', () => {
    it('does not re-run a computed with an absolute location on navigation', async () => {
      const { router } = await newRouter()
      const scope = effectScope()
      let runs = 0
      const route = scope.run(() =>
        computed(() => {
          runs++
          return router.resolve('/foo')
        })
      )!
      expect(route.value.name).toBe('Foo')
      expect(runs).toBe(1)
      await router.push('/search')
      expect(route.value.name).toBe('Foo')
      expect(runs).toBe(1)
      scope.stop()
    })

    it('does not re-run a computed with an absolute object location on navigation', async () => {
      const { router } = await newRouter()
      const scope = effectScope()
      let runs = 0
      const route = scope.run(() =>
        computed(() => {
          runs++
          return router.resolve({
            path: '/foo',
            query: { q: ['1'] },
            hash: '#h',
          })
        })
      )!
      expect(route.value.fullPath).toBe('/foo?q=1#h')
      expect(runs).toBe(1)
      await router.push('/search')
      expect(route.value.fullPath).toBe('/foo?q=1#h')
      expect(runs).toBe(1)
      scope.stop()
    })

    it('re-runs a computed with a relative location on navigation', async () => {
      const { router } = await newRouter()
      const scope = effectScope()
      const route = scope.run(() => computed(() => router.resolve('child')))!
      expect(route.value.path).toBe('/child')
      await router.push('/parent/child')
      expect(route.value.path).toBe('/parent/child')
      scope.stop()
    })
  })

  describe('alias', () => {
    it('navigates to alias', async () => {
      const { router } = await newRouter()
      await router.push('/basic-alias')
      expect(router.currentRoute.value.path).toBe('/basic-alias')
      expect(router.currentRoute.value.matched.at(0)).toBe(aliasRecord)
      expect(router.currentRoute.value.matched.at(0)?.aliasOf).toBe(
        aliasRecordOriginal
      )
    })

    it('does not navigate to alias if already on original record', async () => {
      const { router } = await newRouter()
      const spy = vi.fn()
      await router.push('/basic')
      expect(router.currentRoute.value.path).toBe('/basic')
      router.beforeEach(spy)
      await router.push('/basic-alias')
      expect(spy).not.toHaveBeenCalled()
      expect(router.currentRoute.value.path).toBe('/basic')
    })

    it.skip('does not navigate to alias with children if already on original record', async () => {})

    it.skip('does not navigate to child alias if already on original record', async () => {})
  })

  it('ignores the path when a name is given', async () => {
    const { router } = await newRouter()
    expect(
      router.resolve({
        ...router.resolve('/foo'),
        // @ts-expect-error: name and path together are not typed
        name: 'Param',
        params: { p: 'a/b' },
      })
    ).toMatchObject({ name: 'Param', fullPath: '/p/a%2Fb' })
  })

  it('should be able to resolve a partially updated location', async () => {
    const { router } = await newRouter()
    const resolved = router.resolve({
      // spread the current location
      ...router.currentRoute.value,
      // then update some stuff, creating inconsistencies,
      query: { a: ['1'] },
    })
    expect(resolved).toMatchObject({
      query: { a: ['1'] },
      path: '/',
      fullPath: '/?a=1',
    })
  })

  describe('navigation cancelled', () => {
    async function checkNavigationCancelledOnPush(
      target?: RouteLocationRaw | false
    ) {
      const pending = Promise.withResolvers<void>()
      const history = createMemoryHistory()
      const resolver = createFixedResolver(experimentalRoutes)
      const router = experimental_createRouter({ history, resolver })
      router.beforeEach(async to => {
        if (to.name !== 'Param') return
        // the first navigation gets passed target
        if (to.params.p === 'a') {
          await pending.promise
          return target || undefined
        } else {
          // the second one just passes
          return
        }
      })
      const from = router.currentRoute.value
      const pA = router.push('/p/a')
      // we resolve the second navigation first then the first one
      // and the first navigation should be ignored because at that time
      // the second one will have already been resolved
      await expect(router.push('/p/b')).resolves.toEqual(undefined)
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
      pending.resolve()
      await expect(pA).resolves.toEqual(
        expect.objectContaining({
          to: expect.objectContaining({ path: '/p/a' }),
          from,
          type: NavigationFailureType.cancelled,
        })
      )
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
    }

    it('cancels navigation abort if a newer one is finished on push', async () => {
      await checkNavigationCancelledOnPush(false)
    })

    it('cancels pending in-guard navigations if a newer one is finished on push', async () => {
      await checkNavigationCancelledOnPush('/foo')
    })

    it('cancels pending navigations if a newer one is finished on push', async () => {
      await checkNavigationCancelledOnPush(undefined)
    })

    it('keeps the beforeRouteEnter callback of a newer navigation when an older one resumes', async () => {
      const enterCallback = vi.fn()
      const Page = defineComponent({
        beforeRouteEnter(_to, _from, next) {
          next(enterCallback)
        },
        render: () => h('p', 'page'),
      })
      const authA = Promise.withResolvers<void>()
      const authAStarted = Promise.withResolvers<void>()
      const beforeResolveB = Promise.withResolvers<void>()
      const beforeResolveBStarted = Promise.withResolvers<void>()
      const resolver = createFixedResolver([
        normalizeRouteRecord({
          name: 'home',
          path: new MatcherPatternPathStatic('/'),
          components: {},
        }),
        normalizeRouteRecord({
          name: 'Param',
          path: new MatcherPatternPathDynamic(/^\/p\/([^/]+)$/, { p: [{}] }, [
            'p',
            1,
          ]),
          components: { default: Page },
        }),
      ])
      const router = experimental_createRouter({
        history: createMemoryHistory(),
        resolver,
      })
      await router.push('/')
      mount(RouterView, { global: { plugins: [router] } })
      // navigation A waits before beforeRouteEnter
      router.beforeEach(async to => {
        if (to.fullPath !== '/p/a') return
        authAStarted.resolve()
        await authA.promise
      })
      // navigation B waits after beforeRouteEnter
      router.beforeResolve(async to => {
        if (to.fullPath !== '/p/b') return
        beforeResolveBStarted.resolve()
        await beforeResolveB.promise
      })

      const navigationA = router.push('/p/a')
      await authAStarted.promise
      // B starts while A waits, and registers its callback
      const navigationB = router.push('/p/b')
      await beforeResolveBStarted.promise
      // A resumes while B is pending: it must not drop the callback of B
      authA.resolve()
      await navigationA
      beforeResolveB.resolve()
      await navigationB

      expect(router.currentRoute.value.fullPath).toBe('/p/b')
      expect(enterCallback).toHaveBeenCalledTimes(1)
      expect('next()').toHaveBeenWarned()
    })

    // TODO: the push rejects with the lazy load error instead of a cancelled
    // failure. Fine for now: the navigation still fails, and the error is useful.
    // Fix only if it stays simple and does not add another race condition.
    it.todo('handles a lazy load failure of a cancelled navigation', async () => {
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      const first = Promise.withResolvers<RouteComponent>()
      const second = Promise.withResolvers<RouteComponent>()
      const loadStarted = Promise.withResolvers<void>()
      // not vi.fn(): spies attach a handler to the returned promise
      const loadSecond = () => {
        loadStarted.resolve()
        return second.promise
      }
      const resolver = createFixedResolver([
        normalizeRouteRecord({
          name: 'home',
          path: new MatcherPatternPathStatic('/'),
          components: {},
        }),
        normalizeRouteRecord({
          name: 'Foo',
          path: new MatcherPatternPathStatic('/foo'),
          components: { default: () => first.promise, other: loadSecond },
        }),
      ])
      const router = experimental_createRouter({
        history: createMemoryHistory(),
        resolver,
      })

      const pFoo = router.push('/foo')
      await loadStarted.promise
      // the user navigates away while the chunks load
      await router.push('/')
      first.resolve({})
      second.reject(new Error('network error'))
      await expect(pFoo).resolves.toMatchObject({
        type: NavigationFailureType.cancelled,
      })
      await new Promise(resolve => setTimeout(resolve, 0))
      process.off('unhandledRejection', unhandled)

      expect(unhandled).not.toHaveBeenCalled()
    })

    it('ignores a redirect from a guard of a navigation cancelled while the guard was running', async () => {
      const pending = Promise.withResolvers<void>()
      const guardStarted = Promise.withResolvers<void>()
      const history = createMemoryHistory()
      const resolver = createFixedResolver(experimentalRoutes)
      const router = experimental_createRouter({ history, resolver })
      router.beforeEach(async to => {
        if (to.name !== 'Param' || to.params.p !== 'a') return
        guardStarted.resolve()
        await pending.promise
        return '/foo'
      })
      const from = router.currentRoute.value
      const pA = router.push('/p/a')
      // the guard of the first navigation is running
      await guardStarted.promise
      await expect(router.push('/p/b')).resolves.toEqual(undefined)
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
      pending.resolve()
      await expect(pA).resolves.toEqual(
        expect.objectContaining({
          to: expect.objectContaining({ path: '/p/a' }),
          from,
          type: NavigationFailureType.cancelled,
        })
      )
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
    })

    it('ignores a redirect from a guard of a history navigation cancelled while the guard was running', async () => {
      const pending = Promise.withResolvers<void>()
      const guardStarted = Promise.withResolvers<void>()
      const history = createMemoryHistory()
      const resolver = createFixedResolver(experimentalRoutes)
      const router = experimental_createRouter({ history, resolver })
      await router.push('/p/a')
      await router.push('/')
      router.beforeEach(async to => {
        if (to.name !== 'Param' || to.params.p !== 'a') return
        guardStarted.resolve()
        await pending.promise
        return '/foo'
      })
      // trigger to history.back()
      history.go(-1)
      // the guard of the history navigation is running
      await guardStarted.promise
      await router.push('/p/b')
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
      pending.resolve()
      await tick()
      expect(router.currentRoute.value.fullPath).toBe('/p/b')
    })

    async function checkNavigationCancelledOnPopstate(
      target?: RouteLocationRaw | false
    ) {
      const first = Promise.withResolvers<void>()
      const second = Promise.withResolvers<void>()
      const history = createMemoryHistory()
      const resolver = createFixedResolver(experimentalRoutes)
      const router = experimental_createRouter({ history, resolver })

      // navigate first to add entries to the history stack
      await router.push('/foo')
      await router.push('/p/a')
      await router.push('/p/b')

      router.beforeEach(async (to, from) => {
        if (to.name !== 'Param' && to.name !== 'Foo') return
        if (to.fullPath === '/foo') {
          await first.promise
          return
        } else if (from.fullPath === '/p/b') {
          await second.promise
          // @ts-ignore: same as function above
          return target
        } else {
          return
        }
      })

      // trigger to history.back()
      history.go(-1)
      history.go(-1)

      expect(router.currentRoute.value.fullPath).toBe('/p/b')
      // resolves the last call to history.back() first
      // so we end up on /p/initial
      first.resolve()
      await tick()
      expect(router.currentRoute.value.fullPath).toBe('/foo')
      // resolves the pending navigation, this should be cancelled
      second.resolve()
      await tick()
      expect(router.currentRoute.value.fullPath).toBe('/foo')
    }

    it('cancels pending navigations if a newer one is finished on user navigation (from history)', async () => {
      await checkNavigationCancelledOnPopstate(undefined)
    })

    it('cancels pending in-guard navigations if a newer one is finished on user navigation (from history)', async () => {
      await checkNavigationCancelledOnPopstate('/p/other-place')
    })

    it('cancels navigation abort if a newer one is finished on user navigation (from history)', async () => {
      await checkNavigationCancelledOnPush(undefined)
    })
  })

  describe('scrollBehavior', () => {
    let scrollTo: MockInstance

    beforeAll(() => {
      vi.useFakeTimers()
      scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    })

    beforeEach(() => {
      scrollTo.mockClear()
      window.history.replaceState(null, '', '/')
    })

    afterAll(() => {
      scrollTo.mockRestore()
      vi.useRealTimers()
    })

    // top position to scroll to for each path, distinct so we can tell which
    // navigation applied its scroll
    const positions: Record<string, number> = {
      '/': 3000,
      '/foo': 1000,
      '/p/a': 2000,
    }

    it('does not restore scroll positions for pop navigations with unknown direction', async () => {
      const scrollBehavior = vi.fn()
      const { router } = await newRouter({
        history: createWebHashHistory(),
        scrollBehavior,
      })
      scrollBehavior.mockClear()

      // Plain `<a href="#...">` links and manual `location.hash` writes create
      // a history entry with no state, so the popstate fires with
      // `state: null` and the router cannot compute a direction (delta 0).
      // happy-dom does not fire popstate on hash changes, so dispatch it like
      // a browser would.
      function changeHash(hash: string) {
        window.location.hash = hash
        window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
      }

      changeHash('#/foo')
      await nextNavigation(router)
      changeHash('#/')
      await nextNavigation(router)

      expect(scrollBehavior).toHaveBeenCalledTimes(2)
      expect(scrollBehavior).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ path: '/foo' }),
        expect.objectContaining({ path: '/' }),
        null
      )
      // a stale position saved under the unknown-direction key would show up
      // here as a non-null savedPosition and override the target anchor
      expect(scrollBehavior).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ path: '/' }),
        expect.objectContaining({ path: '/foo' }),
        null
      )
    })

    it('ignores the scroll of navigations superseded before they finish', async () => {
      // scrollBehavior resolves asynchronously, simulating waiting for the DOM
      const scrollBehavior = vi.fn((to: { path: string }) => {
        return new Promise<{ top: number }>(resolve => {
          setTimeout(() => resolve({ top: positions[to.path] }), 100)
        })
      })
      const { router } = await newRouter({ scrollBehavior })
      scrollBehavior.mockClear()

      // a navigation that fully resolves, but whose async scroll is still pending
      await router.push('/foo')
      // superseded before it finishes: it never reaches finalizeNavigation
      router.push('/p/a')
      // the navigation that actually wins
      await router.push('/')

      // /p/a was cancelled before completing so its scrollBehavior never ran
      expect(scrollBehavior).not.toHaveBeenCalledWith(
        expect.objectContaining({ path: '/p/a' }),
        expect.anything(),
        expect.anything()
      )

      // flush the pending scrollBehavior promises
      await vi.runAllTimersAsync()

      expect(router.currentRoute.value.path).toBe('/')
      // only the current navigation's scroll is applied, the stale /foo and the
      // initial / are ignored
      expect(scrollTo).toHaveBeenCalledTimes(1)
      expect(scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ top: 3000 })
      )
    })

    it('does not report scroll errors from superseded navigations', async () => {
      const staleError = new Error('stale scroll')
      const scrollBehavior = vi.fn((to: { path: string }) => {
        return new Promise<{ top: number }>((resolve, reject) => {
          setTimeout(() => {
            if (to.path === '/foo') reject(staleError)
            else resolve({ top: positions[to.path] })
          }, 100)
        })
      })
      const onError = vi.fn()
      const { router } = await newRouter({ scrollBehavior })
      router.onError(onError)

      await router.push('/foo')
      await router.push('/')

      await vi.runAllTimersAsync()

      expect(router.currentRoute.value.path).toBe('/')
      expect(onError).not.toHaveBeenCalled()
      expect(scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ top: 3000 })
      )
    })
  })

  describe('redirectedFrom', () => {
    it('adds a redirectedFrom property with a redirect in record', async () => {
      const { router } = await newRouter({ history: createMemoryHistory() })
      // go to a different route first
      await router.push('/foo')
      router.beforeEach(to => {
        if (to.path === '/home') {
          return { name: 'home' }
        }
        return
      })
      await router.push('/home')
      expect(router.currentRoute.value).toMatchObject({
        path: '/',
        name: 'home',
        redirectedFrom: { path: '/home' },
      })
    })

    it.todo('adds a redirectedFrom property with beforeEnter', async () => {
      const { router } = await newRouter()
      // go to a different route first
      await router.push('/foo')
      await router.push('/home-before')
      expect(router.currentRoute.value).toMatchObject({
        path: '/',
        name: 'home',
        redirectedFrom: { path: '/home-before' },
      })
    })
  })

  describe('redirect', () => {
    it('keeps target params when a guard redirects with only a query', async () => {
      const { router } = await newRouter()
      await router.push('/p/2')
      router.beforeEach(to =>
        to.path === '/p/1' && !to.query.page
          ? { query: { page: ['2'] } }
          : undefined
      )

      await router.push('/p/1')

      expect(router.currentRoute.value.fullPath).toBe('/p/1?page=2')
    })

    it('handles one redirect from route record', async () => {
      const { router } = await newRouter()
      await router.push('/foo')
      await expect(router.push('/home')).resolves.toEqual(undefined)
      const loc = router.currentRoute.value
      expect(loc.name).toBe('home')
      expect(loc.redirectedFrom).toMatchObject({
        path: '/home',
      })
    })

    it('does not inherit params from the current route on a named redirect', async () => {
      const { router } = await newRouter()
      await router.push('/p/42')
      expect(() => router.push('/param-redirect')).toThrow()
      expect('VUE_ROUTER_R0125').toHaveBeenWarnedTimes(1)
      expect(router.currentRoute.value.fullPath).toBe('/p/42')
    })

    it('does not inherit query or hash from the current route on a named redirect', async () => {
      const { router } = await newRouter()
      await router.push('/foo?a=1#h')
      await router.push('/home')
      expect(router.currentRoute.value.fullPath).toBe('/')
    })

    it('does not inherit query or hash from the current route on a guard redirect', async () => {
      const { router } = await newRouter()
      await router.push('/foo?a=1#h')
      router.beforeEach(to =>
        to.name === 'Foo' ? { name: 'Param', params: { p: '1' } } : undefined
      )
      await router.push('/foo')
      expect(router.currentRoute.value.fullPath).toBe('/p/1')
    })

    const relativeRedirects: [string, RouteLocationRaw, string][] = [
      ['string', '2', '/p/2'],
      ['path', { path: '2' }, '/p/2'],
      ['query', { query: { page: ['2'] } }, '/p/1?page=2'],
      ['params', { params: { p: '2' } }, '/p/2'],
      ['hash', { hash: '#new' }, '/p/1#new'],
    ]

    describe.each(['initial', 'push', 'history'] as const)(
      '%s navigation',
      mode => {
        it.each(relativeRedirects)(
          'resolves a relative %s guard redirect against the target',
          async (_type, redirect, expectedPath) => {
            const history = createMemoryHistory()
            const router = experimental_createRouter({
              history,
              resolver: createFixedResolver(experimentalRoutes),
            })
            if (mode === 'history') await router.push('/p/1')
            if (mode !== 'initial') await router.push('/p/9')
            router.beforeEach(to =>
              to.fullPath === '/p/1' ? redirect : undefined
            )

            if (mode === 'history') {
              const navigation = nextNavigation(router)
              router.back()
              await navigation
            } else {
              await router.push('/p/1')
            }

            expect(router.currentRoute.value.fullPath).toBe(expectedPath)
            expect(history.location).toBe(expectedPath)
            expect(router.currentRoute.value.redirectedFrom?.fullPath).toBe(
              '/p/1'
            )
          }
        )
      }
    )

    it('keeps target query and hash in a relative guard redirect', async () => {
      const { router, history } = await newRouter()
      await router.push('/p/1?source=current#current')
      router.beforeEach(to =>
        to.path === '/foo' && !to.query.page
          ? { query: { page: ['2'] } }
          : undefined
      )

      await router.push('/foo?source=target#target')

      expect(router.currentRoute.value.fullPath).toBe(
        '/foo?source=target&page=2#target'
      )
      expect(history.location).toBe('/foo?source=target&page=2#target')
    })

    it('resolves a relative redirect passed to next against the target', async () => {
      const { router, history } = await newRouter()
      router.beforeEach((to, _from, next) => {
        if (to.path === '/foo' && !to.query.page)
          next({ query: { page: ['2'] } })
        else next()
      })

      await router.push('/foo')

      expect('VUE_ROUTER_R0025').toHaveBeenWarned()
      expect(router.currentRoute.value.fullPath).toBe('/foo?page=2')
      expect(history.location).toBe('/foo?page=2')
    })

    it('allows an explicitly resolved relative guard redirect', async () => {
      const { router } = await newRouter()
      await router.push('/p/1')
      router.beforeEach(to =>
        to.name === 'Foo' && !to.query.page
          ? router.resolve({ query: { page: ['2'] } }, to)
          : undefined
      )

      await router.push('/foo?a=1')

      expect(router.currentRoute.value.fullPath).toBe('/foo?a=1&page=2')
    })

    it('allows an explicitly resolved relative string guard redirect', async () => {
      const { router } = await newRouter()
      router.beforeEach(to =>
        to.path === '/users/posva' ? router.resolve('add', to) : undefined
      )

      await router.push('/users/posva')

      expect(router.currentRoute.value.path).toBe('/users/add')
    })

    it('rejects a redirect without a name or a path', async () => {
      const { router } = await newRouter()
      expect(() => router.push('/redirect/relative-object')).toThrow()
      expect('VUE_ROUTER_R0008').toHaveBeenWarned()
    })

    it('disallows a redirect to a relative location', async () => {
      const { router } = await newRouter()
      await router.push('/foo')
      expect(() => router.push('/redirect/relative-string')).toThrow()
      expect('VUE_ROUTER_R0008').toHaveBeenWarned()
      expect(router.currentRoute.value.fullPath).toBe('/foo')
    })

    it('does not preserve query or hash on a plain redirect', async () => {
      const { router } = await newRouter()
      await router.push('/foo')

      await router.push('/home?source=1#source')

      expect(router.currentRoute.value).toMatchObject({
        fullPath: '/',
        query: {},
        hash: '',
        redirectedFrom: { fullPath: '/home?source=1#source' },
      })
    })

    it('only triggers guards once with a redirect option', async () => {
      const { router } = await newRouter()
      const spy = vi.fn((_to, _from) => {})
      router.beforeEach(spy)
      await router.push('/to-foo')
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/foo' }),
        expect.objectContaining({ path: '/' }),
        expect.any(Function)
      )
    })

    it('handles a double redirect from route record', async () => {
      const { router } = await newRouter()
      await expect(router.push('/to-foo2')).resolves.toEqual(undefined)
      const loc = router.currentRoute.value
      expect(loc.name).toBe('Foo')
      expect(loc.redirectedFrom).toMatchObject({
        path: '/to-foo2',
      })
    })

    it('handles query and hash passed in redirect string', async () => {
      const { router } = await newRouter()
      await expect(router.push('/to-foo-query')).resolves.toEqual(undefined)
      expect(router.currentRoute.value).toMatchObject({
        name: 'Foo',
        path: '/foo',
        params: {},
        query: { a: ['2'] },
        hash: '#b',
        redirectedFrom: expect.objectContaining({
          fullPath: '/to-foo-query',
        }),
      })
    })

    it('can keep query and hash if redirect handles it', async () => {
      const { router } = await newRouter()
      await expect(router.push('/to-foo?hey=foo#fa')).resolves.toEqual(
        undefined
      )
      expect(router.currentRoute.value).toMatchObject({
        name: 'Foo',
        path: '/foo',
        params: {},
        query: { hey: ['foo'] },
        hash: '#fa',
        redirectedFrom: expect.objectContaining({
          fullPath: '/to-foo?hey=foo#fa',
        }),
      })
    })

    it('keeps params, query and hash from targetLocation on redirect', async () => {
      const { router } = await newRouter()
      await expect(router.push('/to-p/1?hey=foo#fa')).resolves.toEqual(
        undefined
      )
      expect(router.currentRoute.value).toMatchObject({
        name: 'Param',
        params: { p: '1' },
        query: { hey: ['foo'] },
        hash: '#fa',
        redirectedFrom: expect.objectContaining({
          fullPath: '/to-p/1?hey=foo#fa',
        }),
      })
    })

    it('can discard params on string redirect', async () => {
      const { router } = await newRouter()
      await router.push('/foo')
      await expect(router.push('/redirect-with-param/test')).resolves.toEqual(
        undefined
      )
      expect(router.currentRoute.value.params).toEqual({})
      expect(router.currentRoute.value.query).toEqual({})
      expect(router.currentRoute.value).toMatchObject({
        hash: '',
        redirectedFrom: expect.objectContaining({
          fullPath: '/redirect-with-param/test',
          params: { p: 'test' },
        }),
      })
    })

    it('keeps original replace if redirect', async () => {
      const history = createMemoryHistory()
      const { router } = await newRouter({
        history,
      })
      await router.push('/search')

      await expect(router.replace('/to-foo')).resolves.toEqual(undefined)
      expect(router.currentRoute.value).toMatchObject({
        path: '/foo',
        redirectedFrom: expect.objectContaining({ path: '/to-foo' }),
      })

      history.go(-1)
      await nextNavigation(router)
      expect(router.currentRoute.value).not.toMatchObject({
        path: '/search',
      })
    })

    it('can pass on query and hash when redirecting', async () => {
      const { router } = await newRouter()
      await router.push('/inc-query-hash?n=3#fa')
      const loc = router.currentRoute.value
      expect(loc).toMatchObject({
        name: 'Foo',
        query: {
          n: ['3-2'],
        },
        hash: '#fa-2',
      })
      expect(loc.redirectedFrom).toMatchObject({
        fullPath: '/inc-query-hash?n=3#fa',
        query: { n: ['3'] },
        hash: '#fa',
        path: '/inc-query-hash',
      })
    })

    it('allows a redirect with children', async () => {
      const { router } = await newRouter()
      await expect(
        router.push({ name: 'parent-with-redirect' })
      ).resolves.toEqual(undefined)
      const loc = router.currentRoute.value
      expect(loc.path).toBe('/parent-with-redirect')
      expect(loc.name).toBe('child-for-redirect')
      expect(loc.redirectedFrom).toMatchObject({
        name: 'parent-with-redirect',
        path: '/parent-with-redirect',
      })
    })
  })

  describe('base', () => {
    it('allows base option in abstract history', async () => {
      const history = createMemoryHistory('/app/')
      const { router } = await newRouter({ history })
      expect(router.currentRoute.value).toMatchObject({
        name: 'home',
        fullPath: '/',
        hash: '',
        params: {},
        path: '/',
        query: {},
        meta: {},
      })
      await router.replace('/foo')
      expect(router.currentRoute.value).toMatchObject({
        name: 'Foo',
        fullPath: '/foo',
        hash: '',
        params: {},
        path: '/foo',
        query: {},
      })
    })

    it('allows base option with html5 history', async () => {
      const history = createWebHistory('/app/')
      const { router } = await newRouter({ history })
      expect(router.currentRoute.value).toMatchObject({
        name: 'home',
        fullPath: '/',
        hash: '',
        params: {},
        path: '/',
        query: {},
        meta: {},
      })
      await router.replace('/foo')
      expect(router.currentRoute.value).toMatchObject({
        name: 'Foo',
        fullPath: '/foo',
        hash: '',
        params: {},
        path: '/foo',
        query: {},
      })
    })
  })

  describe.todo('Dynamic Routing', () => {
    it.skip('resolves new added routes', async () => {})

    it.skip('checks if a route exists', async () => {})

    it.skip('can redirect to children in the middle of navigation', async () => {})

    it.skip('can reroute to a replaced route with the same component', async () => {})

    it.skip('can reroute to child', async () => {})

    it.skip('can reroute when adding a new route', async () => {})

    it.skip('stops resolving removed routes', async () => {})

    it.skip('can reroute when removing route', async () => {})

    it.skip('can reroute when removing route through returned function', async () => {})

    it.skip('warns when the parent route is missing', async () => {})

    it.skip('warns when removing a missing route', async () => {})
  })
})
