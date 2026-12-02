/**
 * @vitest-environment happy-dom
 */
import fakePromise from 'faked-promise'
import {
  delay,
  newRouter as createRouter,
  simulateMountedViews,
} from '../utils'
import type { RouteRecordRaw } from '../../src/types'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const Home = { template: `<div>Home</div>` }
const Foo = { template: `<div>Foo</div>` }

const beforeRouteUpdate = vi.fn()
const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
  {
    path: '/guard/:go',
    alias: '/guard-alias/:go',
    component: { ...Foo, beforeRouteUpdate },
  },
]

beforeEach(() => {
  vi.resetAllMocks()
})

describe('beforeRouteUpdate', () => {
  it('calls beforeRouteUpdate guards when changing params', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    // not called on initial navigation
    expect(beforeRouteUpdate).not.toHaveBeenCalled()
    simulateMountedViews(router)

    await router.push('/guard/other')
    expect(beforeRouteUpdate).toHaveBeenCalledTimes(1)
  })

  it('calls beforeRouteUpdate guards when changing params with alias', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    simulateMountedViews(router)

    await router.push('/guard-alias/other')
    expect(beforeRouteUpdate).toHaveBeenCalledTimes(1)
  })

  it('does not call beforeRouteUpdate guard if the view is not mounted', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    await router.push('/guard/other')
    expect(beforeRouteUpdate).not.toHaveBeenCalled()
  })

  it('waits before navigating', async () => {
    const [promise, resolve] = fakePromise()
    const router = createRouter({ routes })
    await router.push('/guard/one')
    simulateMountedViews(router)
    beforeRouteUpdate.mockReturnValueOnce(promise)

    const navigation = router.push('/guard/foo')
    // delay(0) lets the navigation run until it waits for the guard
    await delay(0)
    expect(beforeRouteUpdate).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/guard/one')
    resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/guard/foo')
  })
})
