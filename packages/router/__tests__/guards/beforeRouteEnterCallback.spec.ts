/**
 * @vitest-environment happy-dom
 */
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { RouteRecordRaw } from '../../src/types'
import { createRouter } from '../../src/router'
import { createMemoryHistory } from '../../src/history/memory'
import { vi, describe, expect, it, beforeEach } from 'vitest'

const nextCallbacks = {
  Default: vi.fn(),
  Other: vi.fn(),
}
const Default = defineComponent({
  beforeRouteEnter(_to, _from, next) {
    next(nextCallbacks.Default)
  },
  render: () => h('div', 'Default content'),
})
const Other = defineComponent({
  beforeRouteEnter(_to, _from, next) {
    next(nextCallbacks.Other)
  },
  render: () => h('div', 'Other content'),
})
const Third = defineComponent({
  render: () => h('div', 'Third content'),
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('beforeRouteEnter next callback', () => {
  // the callbacks need a mounted view: they run when its instance is ready
  function factory(routes: RouteRecordRaw[]) {
    const router = createRouter({ history: createMemoryHistory(), routes })
    const wrapper = mount(
      { template: `<router-view /><router-view name="other" />` },
      { global: { plugins: [router] } }
    )

    return { wrapper, router }
  }

  it('calls each beforeRouteEnter callback once', async () => {
    const { router } = factory([
      {
        path: '/:p(.*)',
        // there is no view for third
        components: { default: Default, other: Other, third: Third },
      },
    ])

    await router.isReady()

    expect(nextCallbacks.Default).toHaveBeenCalledTimes(1)
    expect(nextCallbacks.Other).toHaveBeenCalledTimes(1)
  })

  it('keeps the callback of a newer navigation when an older one resumes', async () => {
    const authA = Promise.withResolvers<void>()
    const authAStarted = Promise.withResolvers<void>()
    const beforeResolveB = Promise.withResolvers<void>()
    const beforeResolveBStarted = Promise.withResolvers<void>()
    const { router } = factory([
      { path: '/', component: Third },
      { path: '/p/:p', component: Default },
    ])
    await router.isReady()
    // navigation A waits before beforeRouteEnter
    router.beforeEach(async to => {
      if (to.params.p !== 'a') return
      authAStarted.resolve()
      await authA.promise
    })
    // navigation B waits after beforeRouteEnter
    router.beforeResolve(async to => {
      if (to.params.p !== 'b') return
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
    expect(nextCallbacks.Default).toHaveBeenCalledTimes(1)
  })
})
