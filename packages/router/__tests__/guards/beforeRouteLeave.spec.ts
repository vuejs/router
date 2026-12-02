/**
 * @vitest-environment happy-dom
 */
import { newRouter as createRouter, simulateMountedViews } from '../utils'
import type { RouteRecordRaw } from '../../src/types'
import { NavigationFailureType } from '../../src/errors'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const Home = { template: `<div>Home</div>` }
const Foo = { template: `<div>Foo</div>` }

const beforeRouteLeave = vi.fn()
const nested = {
  parent: vi.fn(),
  a: vi.fn(),
  b: vi.fn(),
  child: vi.fn(),
  grandchild: vi.fn(),
}

const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
  { path: '/foo', component: Foo },
  {
    path: '/guard',
    component: { ...Foo, beforeRouteLeave },
  },
  {
    path: '/nested',
    component: { ...Home, beforeRouteLeave: nested.parent },
    children: [
      {
        path: 'a',
        name: 'nested-a',
        component: { ...Home, beforeRouteLeave: nested.a },
      },
      {
        path: 'b',
        name: 'nested-b',
        component: { ...Home, beforeRouteLeave: nested.b },
      },
      {
        path: 'child',
        component: { ...Home, beforeRouteLeave: nested.child },
        children: [
          {
            path: 'foo',
            component: { ...Home, beforeRouteLeave: nested.grandchild },
          },
        ],
      },
    ],
  },
]

beforeEach(() => {
  vi.resetAllMocks()
})

describe('beforeRouteLeave', () => {
  it('calls beforeRouteLeave guard on navigation', async () => {
    const router = createRouter({ routes })
    await router.push('/guard')
    expect(beforeRouteLeave).not.toHaveBeenCalled()
    simulateMountedViews(router)

    await router.push('/foo')
    expect(beforeRouteLeave).toHaveBeenCalledTimes(1)
  })

  it('does not call beforeRouteLeave guard if the view is not mounted', async () => {
    const router = createRouter({ routes })
    await router.push('/guard')
    await router.push('/foo')
    expect(beforeRouteLeave).not.toHaveBeenCalled()
  })

  it('calls beforeRouteLeave guard on navigation between children', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/a')
    simulateMountedViews(router)

    await router.push('/nested/b')
    // the navigation stays in the parent
    expect(nested.parent).not.toHaveBeenCalled()
    expect(nested.b).not.toHaveBeenCalled()
    expect(nested.a).toHaveBeenCalledTimes(1)
    expect(nested.a).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'nested-b', fullPath: '/nested/b' }),
      expect.objectContaining({ name: 'nested-a', fullPath: '/nested/a' }),
      expect.any(Function)
    )
  })

  it('calls beforeRouteLeave guards from child to parent', async () => {
    const router = createRouter({ routes })
    await router.push('/nested/child/foo')
    simulateMountedViews(router)
    const order: string[] = []
    nested.parent.mockImplementation(() => {
      order.push('parent')
    })
    nested.child.mockImplementation(() => {
      order.push('child')
    })
    nested.grandchild.mockImplementation(() => {
      order.push('grandchild')
    })

    await router.push('/')
    expect(order).toEqual(['grandchild', 'child', 'parent'])
  })

  it('can cancel navigation', async () => {
    const router = createRouter({ routes })
    await router.push('/guard')
    simulateMountedViews(router)
    beforeRouteLeave.mockResolvedValueOnce(false)

    await expect(router.push('/')).resolves.toMatchObject({
      type: NavigationFailureType.aborted,
    })
    expect(router.currentRoute.value.fullPath).toBe('/guard')
  })
})
