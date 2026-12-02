/**
 * @vitest-environment happy-dom
 */
import { delay, newRouter as createRouter } from '../utils'
import type { RouteRecordRaw } from '../../src/types'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const Home = { template: `<div>Home</div>` }
const Foo = { template: `<div>Foo</div>` }
const Nested = { template: `<div>Nested<router-view/></div>` }

const beforeEnter = vi.fn()
const beforeEnters = [vi.fn(), vi.fn()]
const nested = {
  parent: vi.fn(),
  a: vi.fn(),
  child: vi.fn(),
  grandchild: vi.fn(),
}

const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
  { path: '/home', component: Home, beforeEnter },
  { path: '/guard/:n', component: Foo, beforeEnter },
  { path: '/multiple', component: Foo, beforeEnter: beforeEnters },
  {
    path: '/nested',
    component: Nested,
    beforeEnter: nested.parent,
    children: [
      { path: 'a', component: Home, beforeEnter: nested.a },
      {
        path: 'child',
        component: Nested,
        beforeEnter: nested.child,
        children: [
          { path: 'foo', component: Home, beforeEnter: nested.grandchild },
        ],
      },
    ],
  },
]

beforeEach(() => {
  vi.resetAllMocks()
})

describe('beforeEnter', () => {
  it('calls beforeEnter guards on navigation', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    expect(beforeEnter).toHaveBeenCalledTimes(1)
  })

  it('supports an array of beforeEnter', async () => {
    const router = createRouter({ routes })
    await router.push('/multiple')
    for (const guard of beforeEnters) {
      expect(guard).toHaveBeenCalledTimes(1)
      expect(guard).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/multiple' }),
        expect.objectContaining({ path: '/' }),
        expect.any(Function)
      )
    }
  })

  it('calls beforeEnter only on the entering nested records', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/a')
    vi.clearAllMocks()
    await router.push('/nested/child/foo')
    // the navigation stays in the parent and does not enter it again
    expect(nested.parent).not.toHaveBeenCalled()
    expect(nested.a).not.toHaveBeenCalled()
    for (const guard of [nested.child, nested.grandchild]) {
      expect(guard).toHaveBeenCalledTimes(1)
      expect(guard).toHaveBeenCalledWith(
        expect.objectContaining({ path: '/nested/child/foo' }),
        expect.objectContaining({ path: '/nested/a' }),
        expect.any(Function)
      )
    }
  })

  it('calls beforeEnter between different records with the same component', async () => {
    const router = createRouter({ routes })
    await router.push('/')
    expect(beforeEnter).not.toHaveBeenCalled()
    await router.push('/home')
    expect(beforeEnter).toHaveBeenCalledTimes(1)
  })

  it('does not call beforeEnter guard if we were already on the page', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/one')
    expect(beforeEnter).toHaveBeenCalledTimes(1)
    await router.push('/guard/one')
    expect(beforeEnter).toHaveBeenCalledTimes(1)
  })

  it('does not call beforeEnter guard when only params change', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/one')
    await router.push('/guard/two')
    expect(beforeEnter).toHaveBeenCalledTimes(1)
  })

  it('waits before navigating', async () => {
    const pending = Promise.withResolvers<void>()
    const router = createRouter({ routes })
    beforeEnter.mockReturnValueOnce(pending.promise)
    const navigation = router.push('/guard/one')
    // delay(0) lets the navigation run until it waits for the guard
    await delay(0)
    expect(beforeEnter).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/')
    pending.resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/guard/one')
  })

  it('runs an array of beforeEnter one after the other', async () => {
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    const router = createRouter({ routes })
    beforeEnters[0].mockReturnValueOnce(first.promise)
    beforeEnters[1].mockReturnValueOnce(second.promise)

    const navigation = router.push('/multiple')
    await delay(0)
    expect(beforeEnters[0]).toHaveBeenCalledTimes(1)
    expect(beforeEnters[1]).not.toHaveBeenCalled()

    first.resolve()
    await delay(0)
    expect(beforeEnters[1]).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/')

    second.resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/multiple')
  })
})
