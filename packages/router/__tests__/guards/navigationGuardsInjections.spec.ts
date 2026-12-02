/**
 * @vitest-environment happy-dom
 */
import { mount } from '@vue/test-utils'
import { inject } from 'vue'
import { mockWarn } from '../vitest-mock-warn'
import { createMemoryHistory } from '../../src/history/memory'
import { createRouter } from '../../src/router'
import type { RouteComponent, RouteRecordRaw } from '../../src/types'
import { vi, describe, expect, it } from 'vitest'

describe('inject() within navigation guards', () => {
  // inject() warns if it runs with no injection context
  mockWarn()

  const Page = { template: `<div>Page</div>` }

  async function mountRouter(routes: RouteRecordRaw[]) {
    const router = createRouter({ history: createMemoryHistory(), routes })
    mount(
      { template: `<RouterView />` },
      { global: { plugins: [router], provide: { test: 'hello' } } }
    )
    await router.push('/')
    return router
  }

  /**
   * Creates a page with an in-component guard that reports the injection.
   *
   * @param guardName - guard to add to the component
   */
  function withInjectingGuard(
    guardName: 'beforeRouteEnter' | 'beforeRouteUpdate' | 'beforeRouteLeave'
  ) {
    const injected = vi.fn()
    const Component: RouteComponent = {
      ...Page,
      [guardName]() {
        injected(inject('test'))
      },
    }
    return { Component, injected }
  }

  it.each(['beforeEach', 'beforeResolve', 'afterEach'] as const)(
    'router.%s()',
    async guardName => {
      const injected = vi.fn()
      const router = await mountRouter([
        { path: '/', component: Page },
        { path: '/foo', component: Page },
      ])
      router[guardName](() => {
        injected(inject('test'))
      })
      await router.push('/foo')
      expect(injected).toHaveBeenCalledExactlyOnceWith('hello')
    }
  )

  describe('in-component guards', () => {
    it('beforeRouteEnter', async () => {
      const { Component, injected } = withInjectingGuard('beforeRouteEnter')
      await mountRouter([{ path: '/', component: Component }])
      expect(injected).toHaveBeenCalledExactlyOnceWith('hello')
    })

    it('beforeRouteEnter + lazy load', async () => {
      const { Component, injected } = withInjectingGuard('beforeRouteEnter')
      await mountRouter([{ path: '/', component: async () => Component }])
      expect(injected).toHaveBeenCalledExactlyOnceWith('hello')
    })

    it('beforeRouteUpdate', async () => {
      const { Component, injected } = withInjectingGuard('beforeRouteUpdate')
      const router = await mountRouter([{ path: '/', component: Component }])
      await router.push('/#other')
      expect(injected).toHaveBeenCalledExactlyOnceWith('hello')
    })

    it('beforeRouteLeave', async () => {
      const { Component, injected } = withInjectingGuard('beforeRouteLeave')
      const router = await mountRouter([
        { path: '/', component: Component },
        { path: '/foo', component: Page },
      ])
      await router.push('/foo')
      expect(injected).toHaveBeenCalledExactlyOnceWith('hello')
    })
  })
})
