/**
 * @vitest-environment happy-dom
 */
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { RouterOptions } from '../../src/router'
import { createRouter } from '../../src/router'
import { createMemoryHistory } from '../../src/history/memory'
import { vi, describe, expect, it, beforeEach } from 'vitest'
import fakePromise from 'faked-promise'

const nextCallbacks = {
  Default: vi.fn(),
  Other: vi.fn(),
}
const Default = defineComponent({
  beforeRouteEnter(to, from, next) {
    next(nextCallbacks.Default)
  },
  name: 'Default',
  setup() {
    return () => h('div', 'Default content')
  },
})

const Other = defineComponent({
  beforeRouteEnter(to, from, next) {
    next(nextCallbacks.Other)
  },
  name: 'Other',
  setup() {
    return () => h('div', 'Other content')
  },
})

const Third = defineComponent({
  name: 'Third',
  setup() {
    return () => h('div', 'Third content')
  },
})

beforeEach(() => {
  for (const key in nextCallbacks) {
    nextCallbacks[key as keyof typeof nextCallbacks].mockClear()
  }
})

describe('beforeRouteEnter next callback', () => {
  async function factory(options: Partial<RouterOptions>) {
    const history = createMemoryHistory()
    const router = createRouter({
      history,
      routes: [],
      ...options,
    })

    const wrapper = mount(
      {
        template: `
      <div>
        <router-view/>
        <router-view name="other"/>
      </div>
      `,
      },
      {
        global: {
          plugins: [router],
        },
      }
    )

    return { wrapper, router }
  }

  it('calls each beforeRouteEnter callback once', async () => {
    const { router } = await factory({
      routes: [
        {
          path: '/:p(.*)',
          components: {
            default: Default,
            other: Other,
            third: Third,
          },
        },
      ],
    })

    await router.isReady()

    expect(nextCallbacks.Default).toHaveBeenCalledTimes(1)
    expect(nextCallbacks.Other).toHaveBeenCalledTimes(1)
  })

  it('keeps the callback of a newer navigation when an older one resumes', async () => {
    const [authA, resolveAuthA] = fakePromise()
    const [authAStarted, startAuthA] = fakePromise()
    const [resolveB, resolveResolveB] = fakePromise()
    const [resolveBStarted, startResolveB] = fakePromise()
    const { router } = await factory({
      routes: [
        { path: '/', component: Third },
        { path: '/p/:p', component: Default },
      ],
    })
    await router.isReady()
    router.beforeEach(async to => {
      if (to.params.p !== 'a') return
      startAuthA()
      await authA
    })
    router.beforeResolve(async to => {
      if (to.params.p !== 'b') return
      startResolveB()
      await resolveB
    })

    const pA = router.push('/p/a')
    await authAStarted
    // B runs beforeRouteEnter, then waits in beforeResolve
    const pB = router.push('/p/b')
    await resolveBStarted
    resolveAuthA()
    await pA
    resolveResolveB()
    await pB

    expect(router.currentRoute.value.fullPath).toBe('/p/b')
    expect(nextCallbacks.Default).toHaveBeenCalledTimes(1)
  })
})
