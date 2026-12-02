/**
 * @vitest-environment happy-dom
 */
import fakePromise from 'faked-promise'
import { delay, newRouter as createRouter } from '../utils'
import type { RouteRecordRaw } from '../../src/types'
import { NavigationFailureType } from '../../src/errors'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const Home = { template: `<div>Home</div>` }
const Foo = { template: `<div>Foo</div>` }

const beforeRouteEnter = vi.fn()
const named = {
  default: vi.fn(),
  other: vi.fn(),
}
const nested = {
  parent: vi.fn(),
  a: vi.fn(),
  child: vi.fn(),
  grandchild: vi.fn(),
  grandchildParam: vi.fn(),
}

const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
  {
    path: '/guard/:n',
    alias: '/guard-alias/:n',
    component: { ...Foo, beforeRouteEnter },
  },
  {
    path: '/named',
    components: {
      default: { ...Home, beforeRouteEnter: named.default },
      other: { ...Foo, beforeRouteEnter: named.other },
    },
  },
  {
    path: '/nested',
    component: { ...Home, beforeRouteEnter: nested.parent },
    children: [
      {
        path: 'a',
        component: { ...Home, beforeRouteEnter: nested.a },
      },
      {
        path: 'child',
        component: { ...Home, beforeRouteEnter: nested.child },
        children: [
          {
            path: 'foo',
            component: { ...Home, beforeRouteEnter: nested.grandchild },
          },
          {
            path: 'param/:p',
            component: { ...Home, beforeRouteEnter: nested.grandchildParam },
          },
        ],
      },
    ],
  },
]

beforeEach(() => {
  vi.resetAllMocks()
})

describe('beforeRouteEnter', () => {
  it('calls beforeRouteEnter guards on navigation', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
  })

  it('does not call beforeRouteEnter guards on navigation between aliases', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/valid')
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
    await router.push('/guard-alias/valid')
    await router.push('/guard-alias/other')
    await router.push('/guard/other')
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
  })

  it('calls beforeRouteEnter guards on navigation for nested views', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/child/foo')
    expect(nested.parent).toHaveBeenCalledTimes(1)
    expect(nested.child).toHaveBeenCalledTimes(1)
    expect(nested.grandchild).toHaveBeenCalledTimes(1)
    expect(nested.a).not.toHaveBeenCalled()
  })

  it('calls beforeRouteEnter guards only on the entering nested views', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/child')
    vi.clearAllMocks()
    await router.push('/nested/child/foo')
    expect(nested.parent).not.toHaveBeenCalled()
    expect(nested.child).not.toHaveBeenCalled()
    expect(nested.grandchild).toHaveBeenCalledTimes(1)
    expect(nested.grandchild).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/nested/child/foo' }),
      expect.objectContaining({ path: '/nested/child' }),
      expect.any(Function)
    )
  })

  it('does not call beforeRouteEnter guards on param change', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/child/param/1')
    vi.clearAllMocks()
    await router.push('/nested/child/param/2')
    expect(nested.parent).not.toHaveBeenCalled()
    expect(nested.child).not.toHaveBeenCalled()
    expect(nested.grandchildParam).not.toHaveBeenCalled()
  })

  it('calls beforeRouteEnter guards on navigation for named views', async () => {
    const router = createRouter({ routes })
    await router.push('/named')
    expect(named.default).toHaveBeenCalledTimes(1)
    expect(named.other).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/named')
  })

  it('aborts navigation if one of the named views aborts', async () => {
    const router = createRouter({ routes })
    named.default.mockReturnValueOnce(false)
    await expect(router.push('/named')).resolves.toMatchObject({
      type: NavigationFailureType.aborted,
    })
    expect(named.default).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('does not call beforeRouteEnter if we were already on the page', async () => {
    const router = createRouter({ routes })
    await router.push('/guard/one')
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
    await router.push('/guard/one')
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
  })

  it('waits before navigating', async () => {
    const [promise, resolve] = fakePromise()
    const router = createRouter({ routes })
    beforeRouteEnter.mockReturnValueOnce(promise)
    const navigation = router.push('/guard/one')
    // delay(0) lets the navigation run until it waits for the guard
    await delay(0)
    expect(beforeRouteEnter).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.fullPath).toBe('/')
    resolve()
    await navigation
    expect(router.currentRoute.value.fullPath).toBe('/guard/one')
  })
})
