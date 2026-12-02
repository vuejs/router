/**
 * @vitest-environment happy-dom
 */
import { delay, newRouter as createRouter } from '../utils'
import type { RouteRecordRaw } from '../../src/types'
import { vi, describe, expect, it } from 'vitest'
import type {
  RouteLocationNormalized,
  RouteLocationRaw,
} from '../../src/typed-routes/route-location'

const Home = { template: `<div>Home</div>` }
const Foo = { template: `<div>Foo</div>` }
const Nested = { template: `<div>Nested<router-view/></div>` }

const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
  { path: '/foo', component: Foo },
  { path: '/other', component: Foo },
  { path: '/n/:i', name: 'n', component: Home, meta: { requiresLogin: true } },
  {
    path: '/nested',
    component: Nested,
    children: [
      { path: '', name: 'nested-default', component: Foo },
      { path: 'home', name: 'nested-home', component: Home },
    ],
  },
]

describe('router.beforeEach', () => {
  it('calls beforeEach guards on navigation', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    router.beforeEach(spy)
    await router.push('/foo')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('can be removed', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    const remove = router.beforeEach(spy)
    remove()
    await router.push('/foo')
    expect(spy).not.toHaveBeenCalled()
  })

  it('does not call beforeEach guard if we were already on the page', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    await router.push('/foo')
    router.beforeEach(spy)
    await router.push('/foo')
    expect(spy).not.toHaveBeenCalled()
  })

  it('calls beforeEach guards on navigation between children routes', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    await router.push('/nested')
    router.beforeEach(spy)
    await router.push('/nested/home')
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'nested-home' }),
      expect.objectContaining({ name: 'nested-default' }),
      expect.any(Function)
    )
    await router.push('/nested')
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'nested-default' }),
      expect.objectContaining({ name: 'nested-home' }),
      expect.any(Function)
    )
  })

  it('can redirect to a different location', async () => {
    const router = createRouter({ routes })
    await router.push('/foo')
    // only allow going to /other
    const spy = vi.fn((to: RouteLocationNormalized) => {
      if (to.fullPath === '/other') {
        return true
      }
      return '/other'
    })
    router.beforeEach(spy)
    await router.push('/')
    // the guards run again for the redirect, from the same location
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ path: '/' }),
      expect.objectContaining({ path: '/foo' }),
      expect.any(Function)
    )
    expect(spy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ path: '/other' }),
      expect.objectContaining({ path: '/foo' }),
      expect.any(Function)
    )
    expect(router.currentRoute.value.fullPath).toBe('/other')
  })

  it('can add state when redirecting', async () => {
    const router = createRouter({ routes })
    await router.push('/foo')
    router.beforeEach(to => {
      if (to.fullPath === '/other') {
        return true
      }
      return { path: '/other', state: { added: 'state' } }
    })

    await router.push({ path: '/', state: { a: 'a' } })
    expect(router.currentRoute.value.fullPath).toBe('/other')
    // the state of the redirect and the state of the first location merge
    expect(history.state).toMatchObject({ added: 'state', a: 'a' })
  })

  describe('multiple redirects', () => {
    // redirects /n/0 -> /n/1 -> /n/2 -> /n/3
    async function assertRedirect(redirectFn: (i: string) => RouteLocationRaw) {
      const router = createRouter({ routes })
      await router.push('/')
      const spy = vi.fn((to: RouteLocationNormalized) => {
        const i = Number(to.params.i)
        if (i >= 3) {
          return true
        }
        return redirectFn(String(i + 1))
      })
      router.beforeEach(spy)
      await router.push('/n/0')
      expect(spy).toHaveBeenCalledTimes(4)
      expect(router.currentRoute.value.fullPath).toBe('/n/3')
    }

    it('with a string location', async () => {
      await assertRedirect(i => `/n/${i}`)
    })

    it('with a path location', async () => {
      await assertRedirect(i => ({ path: `/n/${i}` }))
    })

    it('with a named location', async () => {
      await assertRedirect(i => ({ name: 'n', params: { i } }))
    })
  })

  it('is called when changing params', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    await router.push('/n/2')
    router.beforeEach(spy)
    await router.push('/n/1')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('is not called with same params', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    await router.push('/n/2')
    router.beforeEach(spy)
    await router.push('/n/2')
    expect(spy).not.toHaveBeenCalled()
  })

  it('waits before navigating', async () => {
    const pending = Promise.withResolvers<void>()
    const router = createRouter({ routes })
    router.beforeEach(() => pending.promise)
    const navigation = router.push('/foo')
    expect(router.currentRoute.value.fullPath).toBe('/')
    pending.resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/foo')
  })

  it('runs the guards one after the other', async () => {
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    const router = createRouter({ routes })
    const guard1 = vi.fn(() => first.promise)
    const guard2 = vi.fn(() => second.promise)
    router.beforeEach(guard1)
    router.beforeEach(guard2)

    const navigation = router.push('/foo')
    // delay(0) lets the navigation run until it waits for a guard
    await delay(0)
    expect(guard1).toHaveBeenCalledTimes(1)
    expect(guard2).not.toHaveBeenCalled()

    first.resolve()
    await delay(0)
    expect(guard2).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/')

    second.resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/foo')
  })

  it('adds meta information', async () => {
    const spy = vi.fn()
    const router = createRouter({ routes })
    router.beforeEach(spy)
    await router.push('/n/2')
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { requiresLogin: true } }),
      expect.objectContaining({ meta: {} }),
      expect.any(Function)
    )
  })
})
