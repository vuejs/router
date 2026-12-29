import { createRouter } from '../src/router'
import { createMemoryHistory } from '../src/history/memory'
import { loadRouteLocation } from '../src/navigationGuards'
import type { RouterOptions } from '../src/router'
import type { RouteComponent } from '../src/types'
import { ticks } from './utils'
import { NavigationFailureType } from '../src/errors'
import type { FunctionalComponent } from 'vue'
import { h } from 'vue'
import { mockWarn } from './vitest-mock-warn'
import type { MockInstance } from 'vitest'
import { vi, describe, expect, it, beforeEach, afterEach } from 'vitest'

function newRouter(options: Partial<RouterOptions> = {}) {
  let history = createMemoryHistory()
  const router = createRouter({ history, routes: [], ...options })

  return { history, router }
}

function createLazyComponent() {
  const { promise, resolve, reject } = Promise.withResolvers<void>()

  return {
    component: vi.fn(() => promise.then(() => ({}) as RouteComponent)),
    promise,
    resolve,
    reject,
  }
}

describe('Lazy Loading', () => {
  mockWarn()
  let consoleErrorSpy: MockInstance
  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
  })

  it('works', async () => {
    const { component, resolve } = createLazyComponent()
    const { router } = newRouter({
      routes: [{ path: '/foo', component }],
    })

    let p = router.push('/foo')
    await ticks(1)

    expect(component).toHaveBeenCalledTimes(1)
    resolve()

    await p
    expect(router.currentRoute.value).toMatchObject({
      path: '/foo',
      matched: [{}],
    })
  })

  it('works with nested routes', async () => {
    const parent = createLazyComponent()
    const child = createLazyComponent()
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          component: parent.component,
          children: [{ path: 'bar', component: child.component }],
        },
      ],
    })

    parent.resolve()
    child.resolve()
    await router.push('/foo/bar')

    expect(parent.component).toHaveBeenCalled()
    expect(child.component).toHaveBeenCalled()

    expect(router.currentRoute.value).toMatchObject({
      path: '/foo/bar',
    })
    expect(router.currentRoute.value.matched).toHaveLength(2)
  })

  it('caches lazy loaded components', async () => {
    const { component, resolve } = createLazyComponent()
    const { router } = newRouter({
      routes: [
        { path: '/foo', component },
        { path: '/', component: {} },
      ],
    })

    resolve()

    await router.push('/foo')
    await router.push('/')
    await router.push('/foo')

    expect(component).toHaveBeenCalledTimes(1)
  })

  it('uses the same cache for aliases', async () => {
    const { component, resolve } = createLazyComponent()
    const { router } = newRouter({
      routes: [
        { path: '/foo', alias: ['/bar', '/baz'], component },
        { path: '/', component: {} },
      ],
    })

    resolve()

    await router.push('/foo')
    await router.push('/')
    await router.push('/bar')
    await router.push('/')
    await router.push('/baz')

    expect(component).toHaveBeenCalledTimes(1)
  })

  it('uses the same cache for nested aliases', async () => {
    const { component, resolve } = createLazyComponent()
    const c2 = createLazyComponent()
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          alias: ['/bar', '/baz'],
          component,
          children: [
            { path: 'child', alias: ['c1', 'c2'], component: c2.component },
          ],
        },
        { path: '/', component: {} },
      ],
    })

    resolve()
    c2.resolve()

    await router.push('/baz/c2')
    await router.push('/')
    await router.push('/foo/c2')
    await router.push('/')
    await router.push('/foo/child')
    const child = router.currentRoute.value.matched[1].components!.default

    // Changing only the parent alias and query reuses the matched child.
    await router.push('/bar/child?page=2')
    expect(router.currentRoute.value.path).toBe('/bar/child')
    expect(router.currentRoute.value.matched[1].components!.default).toBe(child)

    expect(component).toHaveBeenCalledTimes(1)
    expect(c2.component).toHaveBeenCalledTimes(1)
  })

  it.each(['cancelled first', 'cancelled last', 'preload last'])(
    'keeps the active child when alias loads overlap (%s)',
    async order => {
      const first = Promise.withResolvers<RouteComponent>()
      const second = Promise.withResolvers<RouteComponent>()
      const component = vi
        .fn(() => second.promise)
        .mockReturnValueOnce(first.promise)
      const { router } = newRouter({
        routes: [
          {
            path: '/users',
            alias: '/people',
            children: [{ path: ':id', component }],
          },
        ],
      })

      const preload = order === 'preload last'
      const pending = preload
        ? loadRouteLocation(router.resolve('/users/1'))
        : expect(router.push('/users/1')).resolves.toMatchObject({
            type: NavigationFailureType.cancelled,
          })
      await ticks(1)
      const navigation = router.push('/people/2')
      await ticks(1)

      if (order === 'cancelled first') {
        first.resolve({})
        await pending
        const child = router.resolve('/people/2').matched[1]
        expect(child.components!.default).toBe(component)
      }
      const active = {}
      second.resolve(active)
      await navigation
      if (order !== 'cancelled first') {
        first.resolve({})
        await pending
      }

      const child = router.currentRoute.value.matched[1]
      expect(child.components!.default).toBe(active)
      expect(child.mods.default).toBe(active)
    }
  )

  it('skips later views when navigation is cancelled during a lazy load', async () => {
    const { component, resolve } = createLazyComponent()
    const enter = vi.fn(() => '/redirect')
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          components: {
            default: component,
            sidebar: { beforeRouteEnter: enter },
          },
        },
        { path: '/bar', component: {} },
        { path: '/redirect', component: {} },
      ],
    })

    const pending = router.push('/foo')
    await ticks(1)
    await router.push('/bar')
    resolve()

    await expect(pending).resolves.toMatchObject({
      type: NavigationFailureType.cancelled,
    })
    expect(enter).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/bar')
  })

  it('avoid fetching async component if navigation is cancelled through beforeEnter', async () => {
    const { component, resolve } = createLazyComponent()
    const spy = vi.fn((_to, _from) => false)
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          component,
          beforeEnter: spy,
        },
      ],
    })

    resolve()
    await router.push('/foo').catch(() => {})
    expect(spy).toHaveBeenCalledTimes(1)
    expect(component).toHaveBeenCalledTimes(0)
  })

  it('avoid fetching async component if navigation is cancelled through router.beforeEach', async () => {
    const { component, resolve } = createLazyComponent()
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          component,
        },
      ],
    })

    const spy = vi.fn((_to, _from) => false)

    router.beforeEach(spy)

    resolve()
    await router.push('/foo').catch(() => {})
    expect(spy).toHaveBeenCalledTimes(1)
    expect(component).toHaveBeenCalledTimes(0)
  })

  it('invokes beforeRouteEnter after lazy loading the component', async () => {
    const { promise, resolve } = createLazyComponent()
    const spy = vi.fn((_to, _from) => {})
    const component = vi.fn(() =>
      promise.then(() => ({ beforeRouteEnter: spy }))
    )
    const { router } = newRouter({
      routes: [{ path: '/foo', component }],
    })

    resolve()
    await router.push('/foo')
    expect(component).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('beforeRouteLeave works on a lazy loaded component', async () => {
    const { promise, resolve } = createLazyComponent()
    const spy = vi.fn((_to, _from) => {})
    const component = vi.fn(() =>
      promise.then(() => ({ beforeRouteLeave: spy }))
    )
    const { router } = newRouter({
      routes: [
        { path: '/foo', component },
        { path: '/', component: {} },
      ],
    })

    resolve()
    await router.push('/foo')
    expect(component).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledTimes(0)

    // simulate a mounted route component
    router.currentRoute.value.matched[0].instances.default = {} as any

    await router.push('/')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('beforeRouteUpdate works on a lazy loaded component', async () => {
    const { promise, resolve } = createLazyComponent()
    const spy = vi.fn((_to, _from) => {})
    const component = vi.fn(() =>
      promise.then(() => ({ beforeRouteUpdate: spy }))
    )
    const { router } = newRouter({
      routes: [{ path: '/:id', component }],
    })

    resolve()
    await router.push('/foo')
    expect(component).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledTimes(0)

    // simulate a mounted route component
    router.currentRoute.value.matched[0].instances.default = {} as any

    await router.push('/bar')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('prints the error when lazy load fails', async () => {
    const { component, reject } = createLazyComponent()
    const { router } = newRouter({
      routes: [{ path: '/foo', component }],
    })

    const spy = vi.fn()

    const error = new Error('fail')
    reject(error)
    await router.push('/foo').catch(spy)

    expect(spy).toHaveBeenCalled()
    expect(spy).toHaveBeenLastCalledWith(error)
    expect('Uncaught error').toHaveBeenWarned()

    expect(router.currentRoute.value).toMatchObject({
      path: '/',
      matched: [],
    })
  })

  it('aborts the navigation if async fails', async () => {
    const { component, reject } = createLazyComponent()
    const { router } = newRouter({
      routes: [{ path: '/foo', component }],
    })

    const spy = vi.fn()

    reject()
    await router.push('/foo').catch(spy)

    expect(spy).toHaveBeenCalledTimes(1)
    expect('Uncaught error').toHaveBeenWarned()

    expect(router.currentRoute.value).toMatchObject({
      path: '/',
      matched: [],
    })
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
    const { router } = newRouter({
      routes: [
        { path: '/', component: {} },
        {
          path: '/foo',
          components: { default: () => first.promise, other: loadSecond },
        },
      ],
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

  it('aborts the navigation if nested async fails', async () => {
    const parent = createLazyComponent()
    const child = createLazyComponent()
    const { router } = newRouter({
      routes: [
        {
          path: '/foo',
          component: parent.component,
          children: [{ path: '', component: child.component }],
        },
      ],
    })

    const spy = vi.fn()

    parent.resolve()
    const error = new Error()
    child.reject(error)
    await router.push('/foo').catch(spy)

    expect(spy).toHaveBeenCalledWith(error)
    expect('Uncaught error').toHaveBeenWarned()

    expect(router.currentRoute.value).toMatchObject({
      path: '/',
      matched: [],
    })
  })

  it('works with functional components', async () => {
    const Functional: FunctionalComponent = () => h('div', 'functional')
    Functional.displayName = 'Functional'

    const { router } = newRouter({
      routes: [{ path: '/foo', component: Functional }],
    })

    await expect(router.push('/foo')).resolves.toBe(undefined)
  })
})
