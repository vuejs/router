import { describe, expect, it } from 'vitest'
import { createDynamicResolver } from './resolver-dynamic'
import { NO_MATCH_LOCATION } from './resolver-abstract'
import { MatcherPatternPathStatic } from './matchers/matcher-pattern'
import { MatcherPatternQueryParam } from './matchers/matcher-pattern-query'
import { parseClassicPath } from './matchers/matcher-pattern-path-classic'
import { normalizeRouteRecord } from '../router'
import { mockWarn } from '../../../__tests__/vitest-mock-warn'

const components = {}

describe('createDynamicResolver', () => {
  mockWarn()

  it('resolves initial records with string paths', () => {
    const resolver = createDynamicResolver([
      { name: 'home', path: '/', components },
      { name: 'user', path: '/users/:id', components },
    ])
    expect(resolver.resolve('/users/1')).toMatchObject({
      name: 'user',
      params: { id: '1' },
    })
    expect(
      resolver.resolve({ name: 'user', params: { id: '2' } })
    ).toMatchObject({ path: '/users/2' })
    expect(resolver.getRoute('home')!.path).toBeInstanceOf(
      MatcherPatternPathStatic
    )
  })

  it('normalizes added records', () => {
    const resolver = createDynamicResolver()
    const about = resolver.addRoute({
      name: 'about',
      path: '/about',
      components,
    })
    expect(about).toMatchObject({ meta: {}, props: {} })
    expect(about.leaveGuards).toBeInstanceOf(Set)
    expect(about.path).toBeInstanceOf(MatcherPatternPathStatic)
    expect(resolver.getRoutes()).toEqual([about])
  })

  it('keeps already normalized records', () => {
    const record = normalizeRouteRecord({
      name: 'search',
      path: parseClassicPath('/search'),
      query: [new MatcherPatternQueryParam('q', 'q', 'value')],
      components,
    })
    const resolver = createDynamicResolver([record])
    expect(resolver.getRoutes()[0]).toBe(record)
    expect(resolver.resolve('/search?q=vue').params).toEqual({ q: 'vue' })
  })

  it('shares the records of a resolver without sharing its added routes', () => {
    const source = createDynamicResolver([
      { name: 'home', path: '/', components },
    ])
    const first = createDynamicResolver(source.getRoutes())
    const second = createDynamicResolver(source.getRoutes())
    first.addRoute({ name: 'added', path: '/added', components })

    expect(second.resolve('/').name).toBe('home')
    expect(first.resolve('/added').name).toBe('added')
    expect(second.resolve('/added').name).not.toBe('added')
    expect(source.resolve('/added').name).not.toBe('added')
  })

  it('adds and removes routes', () => {
    const resolver = createDynamicResolver()
    const about = resolver.addRoute({
      name: 'about',
      path: '/about',
      components,
    })
    expect(resolver.resolve('/about').name).toBe('about')
    resolver.removeRoute(about)
    expect(resolver.resolve('/about')).toMatchObject(NO_MATCH_LOCATION)
    expect(resolver.getRoute('about')).toBeUndefined()
  })

  it('removes a route by name', () => {
    const resolver = createDynamicResolver([
      { name: 'about', path: '/about', components },
    ])
    resolver.removeRoute('about')
    expect(resolver.getRoutes()).toHaveLength(0)
  })

  it('warns when removing a route that does not exist', () => {
    createDynamicResolver().removeRoute('nope')
    expect('VUE_ROUTER_R0002').toHaveBeenWarned()
  })

  it('warns when adding a custom path matcher', () => {
    const resolver = createDynamicResolver()
    resolver.addRoute({
      name: 'custom',
      path: {
        match: (path: string) => {
          if (path !== '/custom') throw new Error('no match')
          return {}
        },
        build: () => '/custom',
      },
      components,
    })
    expect(resolver.resolve('/custom').name).toBe('custom')
    expect('VUE_ROUTER_R0133').toHaveBeenWarned()
  })

  it('replaces a route with the same name', () => {
    const resolver = createDynamicResolver([
      { name: 'a', path: '/a', components },
    ])
    resolver.addRoute({ name: 'a', path: '/b', components })
    expect(resolver.getRoutes()).toHaveLength(1)
    expect(resolver.resolve('/a')).toMatchObject(NO_MATCH_LOCATION)
    expect(resolver.resolve('/b').name).toBe('a')
  })

  it('warns when resolving relative to a replaced route', () => {
    const resolver = createDynamicResolver([
      { name: 'user', path: '/users/:id', components },
    ])
    const current = resolver.resolve('/users/1')
    resolver.addRoute({ name: 'user', path: '/u/:id', components })

    resolver.resolve({ params: { id: '2' } }, current)
    expect('VUE_ROUTER_R0132').toHaveBeenWarned()
  })

  it('does not warn when resolving relative to an alias', () => {
    const resolver = createDynamicResolver()
    const user = resolver.addRoute({
      name: 'user',
      path: '/users/:id',
      components,
    })
    resolver.addRoute({
      name: 'user',
      path: '/u/:id',
      components,
      aliasOf: user,
    })
    const current = resolver.resolve('/u/1')

    expect(resolver.resolve({ params: { id: '2' } }, current).path).toBe('/u/2')
    expect('VUE_ROUTER_R0132').not.toHaveBeenWarned()
  })

  it('removes children and aliases with the record', () => {
    const resolver = createDynamicResolver()
    const parent = resolver.addRoute({
      name: 'parent',
      path: '/parent',
      components,
    })
    const child = resolver.addRoute({
      name: 'child',
      path: '/parent/child',
      components,
      parent,
    })
    resolver.addRoute({
      name: 'child',
      path: '/alias',
      components,
      parent,
      aliasOf: child,
    })
    resolver.addRoute({ name: 'other', path: '/other', components })
    expect(resolver.resolve('/alias')).toMatchObject({
      name: 'child',
      path: '/alias',
    })

    resolver.removeRoute('parent')
    expect(resolver.getRoutes().map(r => r.name)).toEqual(['other'])
  })

  it('groups records under a parent without a path', () => {
    const resolver = createDynamicResolver()
    const group = normalizeRouteRecord({ meta: { auth: true }, components })
    resolver.addRoute({ name: 'a', path: '/a', components, parent: group })
    resolver.addRoute({ name: 'b', path: '/b', components, parent: group })
    expect(resolver.getRoutes().map(r => r.name)).toEqual(['a', 'b'])
    expect(resolver.resolve('/a').matched).toEqual([
      group,
      resolver.getRoute('a'),
    ])

    resolver.removeRoute(group)
    expect(resolver.getRoutes()).toEqual([])
  })

  it('clears all routes', () => {
    const resolver = createDynamicResolver([
      { name: 'a', path: '/a', components },
      { name: 'b', path: '/b', components },
    ])
    resolver.clearRoutes()
    expect(resolver.getRoutes()).toEqual([])
    expect(resolver.getRoute('a')).toBeUndefined()
  })

  it('ranks routes regardless of the insertion order', () => {
    const resolver = createDynamicResolver([
      { name: 'splat', path: '/:pathMatch(.*)', components },
      { name: 'param', path: '/users/:id', components },
      { name: 'static', path: '/users/me', components },
      { name: 'optional', path: '/:lang?', components },
      { name: 'home', path: '/', components },
    ])
    expect(resolver.getRoutes().map(r => r.name)).toEqual([
      'static',
      'home',
      'param',
      'optional',
      'splat',
    ])
    expect(resolver.resolve('/users/me').name).toBe('static')
    expect(resolver.resolve('/').name).toBe('home')
    expect(resolver.resolve('/a/b').name).toBe('splat')
  })

  it('ranks a descendant before an ancestor with the same path', () => {
    const resolver = createDynamicResolver()
    const parent = resolver.addRoute({
      name: 'parent',
      path: '/users',
      components,
    })
    resolver.addRoute({ name: 'index', path: '/users', components, parent })
    expect(resolver.resolve('/users').name).toBe('index')
  })

  it('parses string paths with the options', () => {
    const resolver = createDynamicResolver(
      [{ name: 'user', path: '/users/:id', components }],
      { caseSensitive: true, trailingSlash: 'always' }
    )
    resolver.addRoute({ name: 'about', path: '/about', components })
    expect(resolver.resolve('/users/1/').name).toBe('user')
    expect(resolver.resolve('/Users/1/')).toMatchObject(NO_MATCH_LOCATION)
    expect(resolver.resolve('/about/').name).toBe('about')
    expect(resolver.resolve('/about')).toMatchObject(NO_MATCH_LOCATION)
  })

  it('matches a path before its optional param child with an ignored trailing slash', () => {
    const resolver = createDynamicResolver(
      [
        { name: 'user', path: '/users/:id?', components },
        { name: 'users', path: '/users', components },
      ],
      { trailingSlash: 'ignore' }
    )
    expect(resolver.resolve('/users/').name).toBe('users')
    expect(resolver.resolve('/users/1').name).toBe('user')
  })
})
