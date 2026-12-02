/**
 * @vitest-environment happy-dom
 */
import { createRouter } from '../../src/router'
import { createMemoryHistory } from '../../src/history/memory'
import { onBeforeRouteLeave } from '../../src/navigationGuards'
import type { RouteRecordRaw } from '../../src/types'
import { defineComponent, onActivated, onDeactivated } from 'vue'
import { mount } from '@vue/test-utils'
import { vi, describe, expect, it } from 'vitest'

const Generic = { template: '<div>Generic</div>' }

async function mountRouter(
  routes: RouteRecordRaw[],
  template = '<router-view />'
) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  mount({ template }, { global: { plugins: [router] } })
  await router.push('/')
  return router
}

describe('onBeforeRouteLeave', () => {
  it('triggers when shared KeepAlive component is reactivated for a different route', async () => {
    const routeLeaveSpy = vi.fn()
    const activatedSpy = vi.fn()
    const deactivatedSpy = vi.fn()
    const setupSpy = vi.fn(() => {
      onBeforeRouteLeave(routeLeaveSpy)
      onActivated(activatedSpy)
      onDeactivated(deactivatedSpy)
      return {}
    })
    // one component for multiple routes, like a list page
    const Shared = defineComponent({
      template: '<div>Shared: {{ $route.path }}</div>',
      setup: setupSpy,
    })

    const router = await mountRouter(
      [
        { path: '/', component: Generic },
        { path: '/a', component: Shared },
        { path: '/other', component: Generic },
        { path: '/b', component: Shared },
      ],
      `<router-view v-slot="{ Component }">
        <keep-alive>
          <component :is="Component" />
        </keep-alive>
      </router-view>`
    )

    // the component mounts and registers the guard on the record of /a
    await router.push('/a')
    expect(routeLeaveSpy).not.toHaveBeenCalled()
    expect(setupSpy).toHaveBeenCalledTimes(1)
    expect(activatedSpy).toHaveBeenCalledTimes(1)

    // the component is kept alive
    await router.push('/other')
    expect(deactivatedSpy).toHaveBeenCalledTimes(1)
    expect(routeLeaveSpy).toHaveBeenCalledTimes(1)

    // the same instance activates again, for a different record
    await router.push('/b')
    expect(activatedSpy).toHaveBeenCalledTimes(2)
    expect(setupSpy).toHaveBeenCalledTimes(1)

    // the guard must be on the record of /b, not only on the record of /a
    await router.push('/')
    expect(routeLeaveSpy).toHaveBeenCalledTimes(2)
  })

  it('removes guards when leaving the route', async () => {
    const spy = vi.fn()
    const WithLeave = defineComponent({
      template: `text`,
      setup() {
        onBeforeRouteLeave(spy)
      },
    })
    const router = await mountRouter([
      { path: '/', component: Generic },
      { path: '/leave', component: WithLeave },
    ])

    await router.push('/leave')
    await router.push('/')
    expect(spy).toHaveBeenCalledTimes(1)
    // a guard that stays registered would run twice here
    await router.push('/leave')
    await router.push('/')
    expect(spy).toHaveBeenCalledTimes(2)
  })
})
