/**
 * @vitest-environment happy-dom
 */
import { defineComponent, h, KeepAlive, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from '../history/memory'
import type { NavigationGuardWithThis } from '../typed-routes'
import { mockWarn } from '../../__tests__/vitest-mock-warn'
import {
  createFixedResolver,
  experimental_createRouter,
  MatcherPatternPathDynamic,
  MatcherPatternPathStatic,
  normalizeRouteRecord,
  RouterView,
} from './index'
import { OptionsApiPlugin } from './options-api'
import type { RouteComponent } from '../types'

const userPath = new MatcherPatternPathDynamic(/^\/u\/([^/]+)$/, { id: [{}] }, [
  'u',
  1,
])

function setup(
  User: RouteComponent | (() => Promise<RouteComponent>),
  {
    plugin = true,
    pluginFirst = false,
    keepAlive = false,
    home = { render: () => h('p', 'home') } as RouteComponent,
    sidebar = undefined as RouteComponent | undefined,
    render = undefined as (() => any) | undefined,
  } = {}
) {
  const router = experimental_createRouter({
    history: createMemoryHistory(),
    resolver: createFixedResolver([
      normalizeRouteRecord({
        name: 'home',
        path: new MatcherPatternPathStatic('/'),
        components: { default: home },
      }),
      normalizeRouteRecord({
        name: 'user',
        path: userPath,
        components: sidebar ? { default: User, sidebar } : { default: User },
      }),
    ]),
  })
  const plugins: any[] = [router]
  if (plugin) plugins.push([OptionsApiPlugin, { router }])
  // the plugin can be installed before the router
  if (pluginFirst) plugins.reverse()
  // apps can share the router, e.g. micro frontends
  const mountApp = (
    render = () =>
      keepAlive
        ? h(RouterView, null, {
            default: ({ Component }: any) => h(KeepAlive, null, [Component]),
          })
        : h(RouterView)
  ) => mount(defineComponent({ render }), { global: { plugins } })
  return { router, wrapper: mountApp(render), mountApp }
}

describe('OptionsApiPlugin', () => {
  mockWarn()

  it('adds $router and $route', async () => {
    const User = defineComponent({
      render(this: any) {
        return h('p', `${this.$route.fullPath} ${!!this.$router.push}`)
      },
    })
    const { router, wrapper } = setup(User)
    await router.push('/u/1')
    expect(wrapper.text()).toBe('/u/1 true')
  })

  it('adds $router and $route when installed before the router', async () => {
    const User = defineComponent({
      render(this: any) {
        return h('p', `${this.$route.fullPath} ${!!this.$router.push}`)
      },
    })
    const { router, wrapper } = setup(User, { pluginFirst: true })
    await router.push('/u/1')
    expect(wrapper.text()).toBe('/u/1 true')
    // the plugin provides the properties, no warning
    expect('VUE_ROUTER_R0135').toHaveBeenWarnedTimes(0)
  })

  it('warns once about $router and $route without the plugin', async () => {
    const User = defineComponent({
      render(this: any) {
        return h('p', `${this.$route.fullPath} ${!!this.$router.push}`)
      },
    })
    const { router, wrapper } = setup(User, { plugin: false })
    await router.push('/u/1')
    await router.push('/u/2')
    expect(wrapper.text()).toBe('/u/2 true')
    expect('VUE_ROUTER_R0135').toHaveBeenWarnedTimes(1)
  })

  it('does not call option guards without the plugin', async () => {
    const enter = vi.fn()
    const leave = vi.fn()
    const User = defineComponent({
      beforeRouteEnter: enter,
      beforeRouteLeave: leave,
      render: () => h('p', 'user'),
    })
    const { router } = setup(User, { plugin: false })
    await router.push('/u/1')
    await router.push('/')
    expect(enter).not.toHaveBeenCalled()
    expect(leave).not.toHaveBeenCalled()
  })

  it('calls beforeRouteEnter before beforeResolve guards', async () => {
    const calls: string[] = []
    const User = defineComponent({
      beforeRouteEnter: () => {
        calls.push('enter')
      },
      render: () => h('p', 'user'),
    })
    const { router } = setup(User)
    router.beforeResolve(() => {
      calls.push('resolve')
    })
    await router.push('/u/1')
    // reused view
    await router.push('/u/2')
    expect(calls).toEqual(['enter', 'resolve', 'resolve'])
  })

  it('calls beforeRouteEnter of lazy components', async () => {
    const enter = vi.fn()
    const User = defineComponent({
      beforeRouteEnter: enter,
      render: () => h('p', 'user'),
    })
    const { router, wrapper } = setup(() => Promise.resolve(User))
    await router.push('/u/1')
    expect(enter).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toBe('user')
  })

  it('can redirect from beforeRouteEnter', async () => {
    const User = defineComponent({
      beforeRouteEnter: to => (to.params.id === '1' ? '/u/2' : undefined),
      render: () => h('p', 'user'),
    })
    const { router } = setup(User)
    await router.push('/u/1')
    expect(router.currentRoute.value.fullPath).toBe('/u/2')
  })

  it('calls the callback of next() with the mounted instance', async () => {
    const callback = vi.fn()
    const User = defineComponent({
      beforeRouteEnter(_to, _from, next) {
        next(vm => callback((vm as any).msg))
      },
      data: () => ({ msg: 'hi' }),
      render: () => h('p', 'user'),
    })
    const { router } = setup(User)
    await router.push('/u/1')
    await nextTick()
    expect(callback).toHaveBeenCalledTimes(1)
    expect(callback).toHaveBeenCalledWith('hi')
    expect('next()').toHaveBeenWarned()
  })

  it('calls the callback of next() for kept alive views', async () => {
    const callback = vi.fn()
    const User = defineComponent({
      beforeRouteEnter(_to, _from, next) {
        next(callback)
      },
      render: () => h('p', 'user'),
    })
    const { router } = setup(User, { keepAlive: true })
    await router.push('/u/1')
    await nextTick()
    await router.push('/')
    await router.push('/u/1')
    await nextTick()
    expect(callback).toHaveBeenCalledTimes(2)
    expect('next()').toHaveBeenWarned()
  })

  it('calls the callback of next() for views reused by another record', async () => {
    const callback = vi.fn()
    const Shared = defineComponent({
      beforeRouteEnter(_to, _from, next) {
        next(callback)
      },
      render: () => h('p', 'shared'),
    })
    const { router } = setup(Shared, { home: Shared })
    await router.push('/')
    await nextTick()
    await router.push('/u/1')
    await nextTick()
    expect(callback).toHaveBeenCalledTimes(2)
    expect('next()').toHaveBeenWarned()
  })

  it('calls the callback of next() for each named view of the same component', async () => {
    const instances: unknown[] = []
    const Shared = defineComponent({
      beforeRouteEnter(_to, _from, next) {
        next(vm => instances.push(vm))
      },
      render: () => h('p', 'shared'),
    })
    const { router } = setup(Shared, {
      sidebar: Shared,
      render: () => [h(RouterView), h(RouterView, { name: 'sidebar' })],
    })
    await router.push('/u/1')
    await nextTick()
    expect(instances).toHaveLength(2)
    expect(new Set(instances).size).toBe(2)
    expect('next()').toHaveBeenWarned()
  })

  it('calls the callback of next() in every app that shares the router', async () => {
    const entered: string[] = []
    const view = (name: string) =>
      defineComponent({
        beforeRouteEnter(_to, _from, next) {
          next(() => entered.push(name))
        },
        render: () => h('p', name),
      })
    const { router, mountApp } = setup(view('default'), {
      sidebar: view('sidebar'),
    })
    mountApp(() => h(RouterView, { name: 'sidebar' }))
    await router.push('/u/1')
    await nextTick()
    expect(entered.sort()).toEqual(['default', 'sidebar'])
    expect('next()').toHaveBeenWarned()
  })

  it('keeps calling beforeRouteEnter after another app that shares the router unmounts', async () => {
    const User = defineComponent({
      beforeRouteEnter: () => false,
      render: () => h('p', 'user'),
    })
    const { router, wrapper, mountApp } = setup(User)
    await router.push('/')
    mountApp()
    wrapper.unmount()
    await router.push('/u/1')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('keeps the beforeRouteEnter callback of a newer navigation when an older one resumes', async () => {
    const callback = vi.fn()
    const User = defineComponent({
      beforeRouteEnter(_to, _from, next) {
        next(callback)
      },
      render: () => h('p', 'user'),
    })
    const { router } = setup(User)
    await router.push('/')
    const authA = Promise.withResolvers<void>()
    const authAStarted = Promise.withResolvers<void>()
    const beforeResolveB = Promise.withResolvers<void>()
    const beforeResolveBStarted = Promise.withResolvers<void>()
    // navigation A waits before beforeRouteEnter
    router.beforeEach(async to => {
      if (to.fullPath !== '/u/a') return
      authAStarted.resolve()
      await authA.promise
    })
    // navigation B waits after beforeRouteEnter
    router.beforeResolve(async to => {
      if (to.fullPath !== '/u/b') return
      beforeResolveBStarted.resolve()
      await beforeResolveB.promise
    })

    const navigationA = router.push('/u/a')
    await authAStarted.promise
    const navigationB = router.push('/u/b')
    await beforeResolveBStarted.promise
    authA.resolve()
    await navigationA
    beforeResolveB.resolve()
    await navigationB
    await nextTick()

    expect(router.currentRoute.value.fullPath).toBe('/u/b')
    expect(callback).toHaveBeenCalledTimes(1)
    expect('next()').toHaveBeenWarned()
  })

  it('calls beforeRouteUpdate and beforeRouteLeave with the instance', async () => {
    const update = vi.fn<NavigationGuardWithThis<{ msg: string }>>()
    const leave = vi.fn<NavigationGuardWithThis<{ msg: string }>>()
    const User = defineComponent({
      beforeRouteUpdate: update,
      beforeRouteLeave: leave,
      data: () => ({ msg: 'hi' }),
      render: () => h('p', 'user'),
    })
    const { router } = setup(User)
    await router.push('/u/1')
    await router.push('/u/2')
    expect(update).toHaveBeenCalledTimes(1)
    expect(update.mock.contexts[0]).toMatchObject({ msg: 'hi' })
    expect(leave).not.toHaveBeenCalled()
    await router.push('/')
    expect(leave).toHaveBeenCalledTimes(1)
    expect(leave.mock.contexts[0]).toMatchObject({ msg: 'hi' })
    // removed once unmounted
    await router.push('/u/3')
    await router.push('/u/4')
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('can cancel a navigation from beforeRouteLeave', async () => {
    const User = defineComponent({
      beforeRouteLeave: () => false,
      render: () => h('p', 'user'),
    })
    const { router, wrapper } = setup(User)
    await router.push('/u/1')
    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/u/1')
    expect(wrapper.text()).toBe('user')
  })

  it('ignores option guards of components that are not route components', async () => {
    const leave = vi.fn()
    const Child = defineComponent({
      beforeRouteLeave: leave,
      render: () => h('span', 'child'),
    })
    const User = defineComponent({ render: () => h(Child) })
    const { router } = setup(User)
    await router.push('/u/1')
    await router.push('/')
    expect(leave).not.toHaveBeenCalled()
  })

  it('calls option guards when the slot adds a ref to the view', async () => {
    const leave = vi.fn()
    const User = defineComponent({
      beforeRouteLeave: leave,
      render: () => h('p', 'user'),
    })
    const { router } = setup(User, {
      render: () =>
        h(RouterView, null, {
          default: ({ Component }: any) =>
            Component && h(Component, { ref: 'view' }),
        }),
    })
    await router.push('/u/1')
    await router.push('/')
    expect(leave).toHaveBeenCalledTimes(1)
  })

  it('ignores option guards of nested instances of the route component', async () => {
    const leave = vi.fn()
    const Tree = defineComponent({
      props: { depth: { type: Number, default: 0 } },
      beforeRouteLeave(this: { depth: number }) {
        leave(this.depth)
      },
      render(this: any) {
        return this.depth ? h('p', 'leaf') : h(Tree, { depth: 1 })
      },
    })
    const { router } = setup(Tree)
    await router.push('/u/1')
    await router.push('/')
    expect(leave).toHaveBeenCalledTimes(1)
    expect(leave).toHaveBeenCalledWith(0)
  })

  it('skips beforeRouteEnter of a navigation canceled while loading components', async () => {
    const enter = vi.fn()
    const User = defineComponent({
      beforeRouteEnter: enter,
      render: () => h('p', 'user'),
    })
    const loaded = Promise.withResolvers<RouteComponent>()
    const loading = Promise.withResolvers<void>()
    const { router } = setup(() => {
      loading.resolve()
      return loaded.promise
    })
    await router.push('/')
    const navigation = router.push('/u/1')
    await loading.promise
    await router.push('/?other')
    loaded.resolve(User)
    await navigation
    expect(enter).not.toHaveBeenCalled()
    expect(router.currentRoute.value.fullPath).toBe('/?other')
  })
})
