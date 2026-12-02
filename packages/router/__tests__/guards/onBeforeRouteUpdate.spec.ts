/**
 * @vitest-environment happy-dom
 */
import { createRouter } from '../../src/router'
import { createMemoryHistory } from '../../src/history/memory'
import { onBeforeRouteUpdate } from '../../src/navigationGuards'
import { RouterView } from '../../src/RouterView'
import type { RouteRecordRaw } from '../../src/types'
import type { ComponentOptions, FunctionalComponent } from 'vue'
import { defineComponent, h, onActivated, onDeactivated } from 'vue'
import { mount } from '@vue/test-utils'
import { delay } from '../utils'
import { vi, describe, expect, it } from 'vitest'

const Generic = { template: '<div>Generic</div>' }

/**
 * Creates a component that registers a spy with `onBeforeRouteUpdate()`.
 *
 * @param name - name of the component
 * @param isAsync - makes `setup()` async, the component then needs `<Suspense>`
 */
function withSpy(name?: string, isAsync = false) {
  const spy = vi.fn()
  const Component = defineComponent({
    name,
    template: `<p>${name || 'No Name'}</p>`,
    setup() {
      onBeforeRouteUpdate(spy)
      return isAsync ? delay(100).then(() => ({})) : {}
    },
  })

  return { spy, Component }
}

type ComponentToMount =
  | Parameters<typeof mount>[0]
  | ComponentOptions
  | FunctionalComponent

function factory(
  routes: RouteRecordRaw[],
  componentToMount: ComponentToMount = () => h(RouterView)
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes,
  })
  const wrapper = mount(componentToMount as any, {
    global: { plugins: [router] },
  })

  return { wrapper, router }
}

describe('onBeforeRouteUpdate', () => {
  it('triggers when shared KeepAlive component is reactivated for a different route', async () => {
    const routeUpdateSpy = vi.fn()
    const activatedSpy = vi.fn()
    const deactivatedSpy = vi.fn()
    const setupSpy = vi.fn(() => {
      onBeforeRouteUpdate(routeUpdateSpy)
      onActivated(activatedSpy)
      onDeactivated(deactivatedSpy)
      return {}
    })

    // one component for multiple routes, like a list page
    const Shared = defineComponent({
      template: '<div>Shared: {{ $route.path }}</div>',
      setup: setupSpy,
    })

    const { router } = factory(
      [
        { path: '/', component: Generic },
        { path: '/a', component: Shared },
        { path: '/b', component: Shared },
      ],
      {
        template: `
          <router-view v-slot="{ Component }">
            <keep-alive>
              <component :is="Component" />
            </keep-alive>
          </router-view>
        `,
      }
    )
    await router.isReady()

    // the component mounts and registers the guard on the record of /a
    await router.push('/a')
    expect(routeUpdateSpy).not.toHaveBeenCalled()
    expect(setupSpy).toHaveBeenCalledTimes(1)
    expect(activatedSpy).toHaveBeenCalledTimes(1)

    // the component is kept alive
    await router.push('/')
    expect(deactivatedSpy).toHaveBeenCalledTimes(1)

    // the same instance activates again, for a different record
    await router.push('/b')
    expect(activatedSpy).toHaveBeenCalledTimes(2)
    expect(setupSpy).toHaveBeenCalledTimes(1)

    // the guard must be on the record of /b, not only on the record of /a
    await router.push('/b?page=2')
    expect(routeUpdateSpy).toHaveBeenCalledTimes(1)
  })

  it('removes update guards when leaving', async () => {
    const { spy: routeUpdate, Component } = withSpy()

    const { router } = factory([
      { path: '/', component: Generic },
      { path: '/foo', component: Component },
    ])

    await router.isReady()
    await router.push('/foo')
    expect(routeUpdate).toHaveBeenCalledTimes(0)
    await router.push('/foo?q')
    expect(routeUpdate).toHaveBeenCalledTimes(1)
    await router.push('/')
    expect(routeUpdate).toHaveBeenCalledTimes(1)
    await router.push('/foo')
    expect(routeUpdate).toHaveBeenCalledTimes(1)
    // a guard that stays registered would run twice here
    await router.push('/foo?q')
    expect(routeUpdate).toHaveBeenCalledTimes(2)
  })

  // NOTE: this one seems to always pass on unit test, so we are using the e2e
  // suspense test as well
  it('works with async setup', async () => {
    const { spy: normalSpy, Component } = withSpy()
    const { spy: asyncSpy, Component: Async } = withSpy('Async', true)

    const { router } = factory(
      [
        { path: '/', component: Component },
        { path: '/async', component: Async },
      ],
      {
        template: `<router-view v-slot="{ Component }">
        <Suspense>
          <component :is="Component" />
        </Suspense>
      </router-view>
      `,
      }
    )

    expect(normalSpy).toHaveBeenCalledTimes(0)
    expect(asyncSpy).toHaveBeenCalledTimes(0)

    await router.push('/async')
    expect(normalSpy).toHaveBeenCalledTimes(0)
    expect(asyncSpy).toHaveBeenCalledTimes(0)

    await router.push({ query: { n: 1 } })
    expect(normalSpy).toHaveBeenCalledTimes(0)
    expect(asyncSpy).toHaveBeenCalledTimes(1)
    expect(asyncSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ fullPath: '/async?n=1' }),
      expect.objectContaining({ fullPath: '/async' }),
      expect.anything()
    )

    await router.push('/')
    expect(normalSpy).toHaveBeenCalledTimes(0)
    expect(asyncSpy).toHaveBeenCalledTimes(1)

    await router.push({ query: { n: 2 } })
    expect(normalSpy).toHaveBeenCalledTimes(1)
    expect(normalSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ fullPath: '/?n=2' }),
      expect.objectContaining({ fullPath: '/' }),
      expect.anything()
    )

    expect(asyncSpy).toHaveBeenCalledTimes(1)

    await router.push('/async')
    expect(normalSpy).toHaveBeenCalledTimes(1)
    expect(asyncSpy).toHaveBeenCalledTimes(1)
  })
})
