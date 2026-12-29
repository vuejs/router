/**
 * @vitest-environment happy-dom
 */
import v8 from 'node:v8'
import { runInNewContext } from 'node:vm'
import {
  createVaporApp,
  defineComponent,
  defineVaporComponent,
  h,
  inject,
  nextTick,
  onActivated,
  onMounted,
  ref,
  unref,
  VaporKeepAlive,
  VaporTransition,
  vaporInteropPlugin,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from '../../history/memory'
import { createRouter } from '../../router'
import { useRoute } from '../../useApi'
import type { RouteRecordRaw } from '../../types'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from '../../navigationGuards'
import { viewDepthKey } from '../../injectionSymbols'
import { onRouteRendered } from '../on-route-rendered'
import {
  createFixedResolver,
  experimental_createRouter,
  MatcherPatternPathStatic,
  normalizeRouteRecord,
} from '../index'
import { RouterLink } from './RouterLink'
import { RouterView } from './RouterView'
import { compileVapor } from '../../tests/vapor'

let events: string[] = []
let host: HTMLElement
let app: ReturnType<typeof createVaporApp> | undefined

beforeEach(() => {
  events = []
  host = document.createElement('div')
  document.body.appendChild(host)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  host.remove()
})

const dom = () => host.textContent?.trim()

// records the navigations displayed by the closest RouterView
function trackNavigations() {
  const depth = unref(inject(viewDepthKey, 0)) - 1
  onRouteRendered(to => {
    events.push(`settled:${depth}:${to.fullPath} dom="${dom()}"`)
  })
}

function page(
  name: string,
  template = `<p>${name} {{ route.fullPath }}</p>`,
  setup?: () => void
) {
  return defineVaporComponent({
    name,
    setup() {
      trackNavigations()
      onMounted(() => events.push(`mounted:${name}`))
      onActivated(() => events.push(`activated:${name}`))
      setup?.()
      return { route: useRoute(), count: ref(0) }
    },
    render: compileVapor(template),
  })
}

// page that never reads the route
const staticPage = (name: string) => page(name, `<p>${name}</p>`)

async function setup(
  routes: RouteRecordRaw[],
  rootTemplate = '<RouterView />',
  rootSetup?: () => Record<string, unknown>
) {
  routes.push({ path: '/__start', component: page('START') })
  const history = createMemoryHistory()
  // avoid the warning about no match found
  history.replace('/__start')
  const router = createRouter({ history, routes })
  app = createVaporApp(
    defineVaporComponent({
      setup: rootSetup,
      render: compileVapor(rootTemplate),
    })
  )
  app.use(router)
  app.component('RouterView', RouterView)
  app.component('RouterLink', RouterLink)
  app.component('KeepAlive', VaporKeepAlive)
  app.component('Transition', VaporTransition as any)
  await router.isReady()
  app.mount(host)
  // let START settle
  await nextTick()
  await nextTick()
  const go = async (to: string) => {
    events = []
    await router.push(to).catch(() => {})
    await nextTick()
    await nextTick()
  }
  return { router, go }
}

describe('Vapor RouterView', () => {
  it('createRouter() does not register the VDOM components in Vapor apps', () => {
    const app = createVaporApp(defineVaporComponent({}))
    app.use(createRouter({ history: createMemoryHistory(), routes: [] }))
    expect(app.component('RouterView')).toBeUndefined()
    expect(app.component('RouterLink')).toBeUndefined()
  })

  it('renders nested views and navigates with links', async () => {
    const Parent = page(
      'Parent',
      `<RouterLink to="/p/a">to a</RouterLink><RouterLink to="/p/b">to b</RouterLink><RouterView />`
    )
    const { router } = await setup([
      {
        path: '/p',
        component: Parent,
        children: [
          { path: 'a', component: staticPage('A') },
          { path: 'b', component: staticPage('B') },
        ],
      },
    ])
    await router.push('/p/a')
    await nextTick()
    expect(dom()).toBe('to ato bA')
    const [a, b] = host.querySelectorAll('a')
    expect(a.className).toBe('router-link-active router-link-exact-active')
    expect(a.getAttribute('aria-current')).toBe('page')
    expect(b.className).toBe('')
    b.click()
    await vi.waitFor(() => expect(dom()).toBe('to ato bB'))
    expect(router.currentRoute.value.fullPath).toBe('/p/b')
    expect(b.className).toBe('router-link-active router-link-exact-active')
  })

  it('passes route props and attrs to the view', async () => {
    const User = defineVaporComponent({
      props: { id: String },
      render: compileVapor('<p>{{ $props.id }}</p>'),
    })
    const { go } = await setup(
      [{ path: '/u/:id', component: User, props: true }],
      '<RouterView class="view" data-x="1" />'
    )
    await go('/u/1')
    const p = host.querySelector('p')!
    expect(p.textContent).toBe('1')
    expect(p.className).toBe('view')
    expect(p.getAttribute('data-x')).toBe('1')
    await go('/u/2')
    expect(host.querySelector('p')!.textContent).toBe('2')
  })

  it('renders named views', async () => {
    const { go } = await setup(
      [
        {
          path: '/n',
          components: { default: staticPage('D'), aside: staticPage('Aside') },
        },
      ],
      '<RouterView /><RouterView name="aside" />'
    )
    await go('/n')
    expect(dom()).toBe('DAside')
  })

  it('displays the route prop', async () => {
    const { router } = await setup(
      [
        { path: '/a', component: page('A') },
        { path: '/b', component: page('B') },
      ],
      '<RouterView :route="shown" />',
      () => ({ shown: ref() })
    )
    await router.push('/a')
    await nextTick()
    expect(dom()).toBe('A /a')
  })

  it('renders VDOM route components with vaporInteropPlugin', async () => {
    const leave = vi.fn()
    const Vdom = (name: string) =>
      defineComponent({
        setup() {
          trackNavigations()
          onBeforeRouteLeave(leave)
          return () => h('p', name)
        },
      })
    const history = createMemoryHistory()
    const router = createRouter({
      history,
      routes: [
        { path: '/a', component: Vdom('A') },
        { path: '/b', component: Vdom('B') },
      ],
    })
    app = createVaporApp(
      defineVaporComponent({ render: compileVapor('<RouterView />') })
    )
    app.use(vaporInteropPlugin).use(router)
    app.component('RouterView', RouterView)
    app.mount(host)
    await router.push('/a')
    await nextTick()
    await nextTick()
    await router.push('/b')
    await nextTick()
    await nextTick()
    expect(dom()).toBe('B')
    expect(leave).toHaveBeenCalledTimes(1)
    expect(events).toEqual(['settled:0:/a dom="A"', 'settled:0:/b dom="B"'])
  })

  it('calls option guards of VDOM route components', async () => {
    const update = vi.fn()
    const leave = vi.fn()
    const User = defineComponent({
      beforeRouteUpdate: update,
      beforeRouteLeave: leave,
      setup: () => ({ msg: 'hi' }),
      render: () => h('p', 'User'),
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/u/:id', component: User },
        { path: '/other', component: staticPage('Other') },
      ],
    })
    app = createVaporApp(
      defineVaporComponent({ render: compileVapor('<RouterView />') })
    )
    app.use(vaporInteropPlugin).use(router)
    app.component('RouterView', RouterView)
    app.mount(host)
    await router.push('/u/1')
    await nextTick()
    await router.push('/u/2')
    await router.push('/other')
    expect(update).toHaveBeenCalledTimes(1)
    expect(leave).toHaveBeenCalledTimes(1)
    expect(leave.mock.contexts[0]).toMatchObject({ msg: 'hi' })
  })

  it('keeps the VDOM leave guard when a cached view has a template ref', async () => {
    const leave = vi.fn(() => false)
    const User = defineComponent({
      props: { id: String },
      expose: ['id'],
      beforeRouteLeave: leave,
      render() {
        return h('p', this.id)
      },
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/u/:id', component: User, props: true },
        { path: '/other', component: staticPage('Other') },
      ],
    })
    const view = ref()
    await router.push('/u/1')
    app = createVaporApp(
      defineVaporComponent({
        setup: () => ({ view }),
        render: compileVapor(`<RouterView v-slot="{ Component }">
          <KeepAlive><component :is="Component" ref="view" /></KeepAlive>
        </RouterView>`),
      })
    )
    app.use(vaporInteropPlugin).use(router)
    app.component('RouterView', RouterView)
    app.mount(host)
    await nextTick()
    expect(view.value.id).toBe('1')

    await router.push('/u/2')
    await nextTick()
    expect(view.value.id).toBe('2')
    await router.push('/other')
    expect(leave).toHaveBeenCalledTimes(1)
    expect(leave.mock.contexts[0]).toBe(view.value)
    expect(router.currentRoute.value.path).toBe('/u/2')
  })

  it('keeps the VDOM leave guard exposed instance when <component> has a dynamic null ref', async () => {
    const leave = vi.fn(() => false)
    const User = defineComponent({
      props: { id: String },
      setup(props, { expose }) {
        expose({ secret: () => props.id })
        return () => h('p', props.id)
      },
      beforeRouteLeave: leave,
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/u/:id', component: User, props: true },
        { path: '/other', component: staticPage('Other') },
      ],
    })
    const dynamicRef = ref<unknown>(null)
    await router.push('/u/1')
    app = createVaporApp(
      defineVaporComponent({
        setup: () => ({ dynamicRef }),
        render: compileVapor(`<RouterView v-slot="{ Component }">
          <component :is="Component" :ref="dynamicRef" />
        </RouterView>`),
      })
    )
    app.use(vaporInteropPlugin).use(router)
    app.component('RouterView', RouterView)
    app.mount(host)
    await nextTick()

    await router.push('/other')
    expect(leave).toHaveBeenCalledTimes(1)
    expect((leave.mock.contexts[0] as any)?.secret?.()).toBe('1')
    expect(router.currentRoute.value.path).toBe('/u/1')
  })

  it('renders VDOM route components of the experimental router', async () => {
    const leave = vi.fn()
    const page = (name: string) =>
      normalizeRouteRecord({
        name,
        path: new MatcherPatternPathStatic(`/${name}`),
        components: {
          default: defineComponent({
            setup: () => onBeforeRouteLeave(leave),
            render: () => h('p', name),
          }),
        },
      })
    const router = experimental_createRouter({
      history: createMemoryHistory(),
      resolver: createFixedResolver([page('a'), page('b')]),
    })
    app = createVaporApp(
      defineVaporComponent({ render: compileVapor('<RouterView />') })
    )
    app.use(vaporInteropPlugin).use(router)
    app.component('RouterView', RouterView)
    app.mount(host)
    await router.push('/a')
    await nextTick()
    await router.push('/b')
    await nextTick()
    expect(dom()).toBe('b')
    expect(leave).toHaveBeenCalledTimes(1)
  })

  describe('guards', () => {
    it('does not call option guards of Vapor route components', async () => {
      const enter = vi.fn()
      const update = vi.fn()
      const leave = vi.fn()
      const User = defineVaporComponent({
        beforeRouteEnter: enter,
        beforeRouteUpdate: update,
        beforeRouteLeave: leave,
        setup: () => ({}),
        render: compileVapor('<p>User</p>'),
      } as any)
      const { go } = await setup([
        { path: '/u/:id', component: User },
        { path: '/other', component: staticPage('Other') },
      ])
      await go('/u/1')
      await go('/u/2')
      await go('/other')
      expect(dom()).toBe('Other')
      expect(enter).not.toHaveBeenCalled()
      expect(update).not.toHaveBeenCalled()
      expect(leave).not.toHaveBeenCalled()
    })

    it('calls in-component leave and update guards', async () => {
      const leave = vi.fn()
      const update = vi.fn()
      const User = page('User', undefined, () => {
        onBeforeRouteLeave(leave)
        onBeforeRouteUpdate(update)
      })
      const { go } = await setup([
        { path: '/u/:id', component: User },
        { path: '/other', component: staticPage('Other') },
      ])
      await go('/u/1')
      await go('/u/2')
      expect(update).toHaveBeenCalledTimes(1)
      expect(leave).toHaveBeenCalledTimes(0)
      await go('/other')
      expect(leave).toHaveBeenCalledTimes(1)
      // removed once unmounted
      await go('/u/3')
      await go('/other')
      expect(leave).toHaveBeenCalledTimes(2)
      expect(update).toHaveBeenCalledTimes(1)
    })

    it('keeps leave guards of a view reused by another record', async () => {
      const leave = vi.fn()
      const Shared = page('S', undefined, () => onBeforeRouteLeave(leave))
      const { go } = await setup([
        { path: '/x', component: Shared },
        { path: '/y', component: Shared },
        { path: '/other', component: staticPage('Other') },
      ])
      await go('/x')
      await go('/y')
      expect(events).not.toContain('mounted:S')
      // leaving the record /x
      expect(leave).toHaveBeenCalledTimes(1)
      await go('/other')
      expect(leave).toHaveBeenCalledTimes(2)
    })

    it('can cancel a navigation from a leave guard', async () => {
      const Page = page('A', undefined, () => onBeforeRouteLeave(() => false))
      const { go, router } = await setup([
        { path: '/a', component: Page },
        { path: '/b', component: staticPage('B') },
      ])
      await go('/a')
      await go('/b')
      expect(router.currentRoute.value.fullPath).toBe('/a')
      expect(dom()).toBe('A /a')
    })
  })

  describe('v-slot', () => {
    it('creates the view once when Component is read several times', async () => {
      const leave = vi.fn()
      let setups = 0
      const A = page('A', undefined, () => {
        setups++
        onBeforeRouteLeave(leave)
      })
      const { go } = await setup(
        [
          { path: '/a', component: A },
          { path: '/b', component: staticPage('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <component v-if="Component" :is="Component" />
        </RouterView>`
      )
      await go('/a')
      expect(dom()).toBe('A /a')
      expect(setups).toBe(1)
      await go('/b')
      expect(leave).toHaveBeenCalledTimes(1)
      await go('/a')
      await go('/b')
      expect(leave).toHaveBeenCalledTimes(2)
      expect(setups).toBe(2)
    })

    it('creates a new view when its key changes during the creation flush', async () => {
      let setups = 0
      const viewKey = ref(0)
      let keyChanged = false
      const A = page('A', undefined, () => {
        setups++
        onMounted(() => {
          // change the key before the creation flush is over
          if (!keyChanged) {
            keyChanged = true
            viewKey.value++
          }
        })
      })
      const { go } = await setup(
        [{ path: '/a', component: A }],
        `<RouterView v-slot="{ Component }">
          <component v-if="Component" :is="Component" :key="viewKey" />
        </RouterView>`,
        () => ({ viewKey })
      )
      await go('/a')
      expect(dom()).toBe('A /a')
      // the keyed branch change must not reuse the mounted view
      expect(setups).toBe(2)
    })

    it('Component is undefined without a match', async () => {
      await setup(
        [],
        `<RouterView v-slot="{ Component }">
          <component v-if="Component" :is="Component" />
          <p v-else>none</p>
        </RouterView>`
      )
      expect(dom()).toBe('START /__start')
      await app!.config.globalProperties.$router.push('/nope')
      await nextTick()
      expect(dom()).toBe('none')
    })

    it('exposes the route', async () => {
      const { go } = await setup(
        [{ path: '/a', component: staticPage('A') }],
        `<RouterView v-slot="{ Component, route }">
          <component :is="Component" />
          <p>{{ route.fullPath }}</p>
        </RouterView>`
      )
      await go('/a?q=1')
      expect(dom()).toBe('A/a?q=1')
    })

    it('keeps views alive', async () => {
      const Counter = page(
        'Counter',
        `<button @click="count++">{{ count }}</button>`
      )
      const { go } = await setup(
        [
          { path: '/c', component: Counter },
          { path: '/b', component: staticPage('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <KeepAlive><component :is="Component" /></KeepAlive>
        </RouterView>`
      )
      await go('/c')
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('1')
      await go('/b')
      await go('/c')
      expect(dom()).toBe('1')
      expect(events).toContain('activated:Counter')
      expect(events).not.toContain('mounted:Counter')
    })

    it('keeps keyed views alive separately with KeepAlive and :key', async () => {
      let setups = 0
      const User = page(
        'User',
        `<button @click="count++">{{ count }}:{{ route.params.id }}</button>`,
        () => setups++
      )
      const { go } = await setup(
        [{ path: '/u/:id', component: User }],
        `<RouterView v-slot="{ Component, route }">
          <KeepAlive><component :is="Component" :key="route.path" /></KeepAlive>
        </RouterView>`
      )
      await go('/u/1')
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('1:1')

      await go('/u/2')
      expect(dom()).toBe('0:2')
      expect(setups).toBe(2)

      await go('/u/1')
      expect(dom()).toBe('1:1')
      expect(setups).toBe(2)
      expect(events).toContain('activated:User')
    })

    it('forwards props and slots passed to <component :is="Component">', async () => {
      const Page = defineVaporComponent({
        props: { id: String, extra: String },
        render: compileVapor(
          '<p>{{ $props.id }}:{{ $props.extra }}:<slot /></p>'
        ),
      })
      const extra = ref('init')
      const { go } = await setup(
        [{ path: '/u/:id', component: Page, props: true }],
        `<RouterView class="view" v-slot="{ Component }">
          <component :is="Component" :extra="extra" class="slot-cls">child</component>
        </RouterView>`,
        () => ({ extra })
      )
      await go('/u/1')
      const p = host.querySelector('p')!
      expect(p.textContent).toBe('1:init:child')
      expect(p.className).toBe('view slot-cls')

      extra.value = 'next'
      await nextTick()
      expect(p.textContent).toBe('1:next:child')
    })

    it('defers incoming setup until outgoing leaves in Transition mode="out-in"', async () => {
      const order: string[] = []
      let finishLeave: (() => void) | undefined
      const A = defineVaporComponent({
        setup() {
          order.push('setup:A')
        },
        render: compileVapor('<p>A</p>'),
      })
      const B = defineVaporComponent({
        setup() {
          order.push('setup:B')
          onMounted(() => order.push('mounted:B'))
        },
        render: compileVapor('<p>B</p>'),
      })
      const { router } = await setup(
        [
          { path: '/a', component: A },
          { path: '/b', component: B },
        ],
        `<RouterView v-slot="{ Component }">
          <Transition mode="out-in" :css="false" @leave="onLeave">
            <component :is="Component" />
          </Transition>
        </RouterView>`,
        () => ({
          onLeave(_el: Element, done: () => void) {
            order.push('leave:A')
            finishLeave = done
          },
        })
      )
      await router.push('/a')
      await nextTick()
      finishLeave?.()
      await nextTick()
      await nextTick()
      order.length = 0
      finishLeave = undefined

      await router.push('/b')
      await nextTick()
      expect(order).toEqual(['leave:A'])

      finishLeave!()
      await nextTick()
      await nextTick()
      expect(order).toEqual(['leave:A', 'setup:B', 'mounted:B'])
      expect(dom()).toBe('B')
    })

    it('does not throw when leaving to an unmatched route under Transition', async () => {
      let finishLeave: (() => void) | undefined
      const runFinishLeave = () => finishLeave?.()
      const Page = defineVaporComponent({
        props: { id: String },
        render: compileVapor('<p>{{ $props.id }}</p>'),
      })
      const { router } = await setup(
        [{ path: '/u/:id', component: Page, props: true }],
        `<RouterView v-slot="{ Component }">
          <Transition mode="out-in" :css="false" @leave="onLeave">
            <component :is="Component" />
          </Transition>
        </RouterView>`,
        () => ({
          onLeave(_el: Element, done: () => void) {
            finishLeave = done
          },
        })
      )
      await router.push('/u/1')
      await nextTick()
      runFinishLeave()
      await nextTick()
      expect(dom()).toBe('1')

      finishLeave = undefined
      await router.push('/nope')
      await nextTick()
      runFinishLeave()
      await nextTick()
      expect(dom()).toBe('')
    })

    it('passes object and function route props and reacts to route prop updates', async () => {
      const WithProps = defineVaporComponent({
        props: { id: [String, Number], other: String },
        render: compileVapor('<p>{{ $props.id }}:{{ $props.other }}</p>'),
      })
      const { go } = await setup([
        {
          path: '/obj',
          component: WithProps,
          props: { id: 'foo', other: 'fixed' },
        },
        {
          path: '/fn/:id',
          component: WithProps,
          props: route => ({
            id: Number(route.params.id) * 2,
            other: String(route.query.q || ''),
          }),
        },
      ])
      await go('/obj')
      expect(dom()).toBe('foo:fixed')
      await go('/fn/3?q=hi')
      expect(dom()).toBe('6:hi')
      await go('/fn/4?q=next')
      expect(dom()).toBe('8:next')
    })

    it('exposes the view through a template ref', async () => {
      const Page = defineVaporComponent({
        setup: (_props, { expose }) => expose({ msg: 'hi' }),
        render: compileVapor('<p>A</p>'),
      })
      const view = ref()
      const { go } = await setup(
        [{ path: '/a', component: Page }],
        `<RouterView v-slot="{ Component }">
          <component :is="Component" ref="view" />
        </RouterView>`,
        () => ({ view })
      )
      await go('/a')
      expect(view.value.msg).toBe('hi')
    })
  })

  describe('onRouteRendered', () => {
    it('initial navigation', async () => {
      const { go } = await setup([{ path: '/a', component: page('A') }])
      await go('/a')
      expect(events).toEqual(['mounted:A', 'settled:0:/a dom="A /a"'])
    })

    it('when mounted after the initial navigation', async () => {
      const history = createMemoryHistory()
      history.replace('/a')
      const router = createRouter({
        history,
        routes: [{ path: '/a', component: page('A') }],
      })
      app = createVaporApp(
        defineVaporComponent({ render: compileVapor('<RouterView />') })
      )
      app.use(router)
      app.component('RouterView', RouterView)
      await router.isReady()
      app.mount(host)
      await nextTick()
      expect(events).toEqual(['mounted:A', 'settled:0:/a dom="A /a"'])
    })

    it('component not reused', async () => {
      const { go } = await setup([
        { path: '/a', component: page('A') },
        { path: '/b', component: page('B') },
      ])
      await go('/a')
      await go('/b')
      expect(events).toEqual(['mounted:B', 'settled:0:/b dom="B /b"'])
    })

    it('component reused with params', async () => {
      const { go } = await setup([{ path: '/u/:id', component: page('U') }])
      await go('/u/1')
      await go('/u/2')
      expect(events).toEqual(['settled:0:/u/2 dom="U /u/2"'])
    })

    it('same component on different records', async () => {
      const Shared = page('S')
      const { go } = await setup([
        { path: '/x', component: Shared },
        { path: '/y', component: Shared },
      ])
      await go('/x')
      await go('/y')
      expect(events).toEqual(['settled:0:/y dom="S /y"'])
    })

    it('page that does not read the route (query change)', async () => {
      const { go } = await setup([{ path: '/s', component: staticPage('S') }])
      await go('/s')
      await go('/s?q=1')
      expect(events).toEqual(['settled:0:/s?q=1 dom="S"'])
    })

    it('component keyed by path', async () => {
      const { go } = await setup(
        [{ path: '/u/:id', component: page('U') }],
        `<RouterView v-slot="{ Component, route }">
          <component :is="Component" :key="route.path" />
        </RouterView>`
      )
      await go('/u/1')
      await go('/u/2')
      expect(events).toEqual(['mounted:U', 'settled:0:/u/2 dom="U /u/2"'])
    })

    it('does not log unrelated re-renders', async () => {
      const Counter = page(
        'Counter',
        `<button @click="count++">{{ count }}</button>`
      )
      const { go } = await setup([{ path: '/c', component: Counter }])
      await go('/c')
      events = []
      host.querySelector('button')!.click()
      await nextTick()
      await nextTick()
      expect(dom()).toBe('1')
      expect(events).toEqual([])
    })

    it('nested views', async () => {
      const { go } = await setup([
        {
          path: '/p',
          component: page('P', '<p>P</p><RouterView />'),
          children: [
            { path: 'a', component: page('A') },
            { path: 'b', component: page('B') },
          ],
        },
      ])
      await go('/p/a')
      expect(events).toEqual([
        'mounted:A',
        'mounted:P',
        'settled:0:/p/a dom="PA /p/a"',
        'settled:1:/p/a dom="PA /p/a"',
      ])
      await go('/p/b')
      expect(events).toEqual([
        'mounted:B',
        'settled:0:/p/b dom="PB /p/b"',
        'settled:1:/p/b dom="PB /p/b"',
      ])
    })

    it('named views', async () => {
      const { go } = await setup(
        [
          {
            path: '/n',
            components: { default: page('D'), aside: page('Aside') },
          },
        ],
        '<RouterView /><RouterView name="aside" />'
      )
      await go('/n')
      expect(events).toEqual([
        'mounted:D',
        'mounted:Aside',
        'settled:0:/n dom="D /nAside /n"',
        'settled:0:/n dom="D /nAside /n"',
      ])
    })

    it('KeepAlive activation', async () => {
      const { go } = await setup(
        [
          { path: '/a', component: page('A') },
          { path: '/b', component: page('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <KeepAlive><component :is="Component" /></KeepAlive>
        </RouterView>`
      )
      await go('/a')
      await go('/b')
      await go('/a')
      expect(events).toEqual(['activated:A', 'settled:0:/a dom="A /a"'])
    })

    it('ignores failed navigations', async () => {
      const { go, router } = await setup([
        { path: '/a', component: page('A') },
        { path: '/b', component: page('B'), beforeEnter: () => false },
      ])
      await go('/a')
      await go('/b')
      expect(router.currentRoute.value.fullPath).toBe('/a')
      expect(events).toEqual([])
    })

    it('passes the previously displayed route of the view', async () => {
      const spy = vi.fn()
      const A = page('A', undefined, () =>
        onRouteRendered((to, from) => spy(to.fullPath, from.fullPath))
      )
      const { go } = await setup([{ path: '/a/:id', component: A }])
      await go('/a/1')
      await go('/a/2')
      expect(spy.mock.calls).toEqual([
        ['/a/1', '/__start'],
        ['/a/2', '/a/1'],
      ])
    })

    it('Transition out-in', async () => {
      const { go } = await setup(
        [
          { path: '/a', component: page('A') },
          { path: '/b', component: page('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <Transition mode="out-in"><component :is="Component" /></Transition>
        </RouterView>`
      )
      await go('/a')
      await vi.waitFor(() => expect(dom()).toBe('A /a'))
      await go('/b')
      await vi.waitFor(() =>
        expect(events).toEqual(['mounted:B', 'settled:0:/b dom="B /b"'])
      )
    })

    it('Transition out-in + KeepAlive', async () => {
      const { go } = await setup(
        [
          { path: '/a', component: page('A') },
          { path: '/b', component: page('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <Transition mode="out-in">
            <KeepAlive><component :is="Component" /></KeepAlive>
          </Transition>
        </RouterView>`
      )
      await go('/a')
      await vi.waitFor(() => expect(dom()).toBe('A /a'))
      await go('/b')
      await vi.waitFor(() => expect(dom()).toBe('B /b'))
      await go('/a')
      await vi.waitFor(() =>
        expect(events).toEqual(['activated:A', 'settled:0:/a dom="A /a"'])
      )
    })
  })

  describe('memory cleanup', () => {
    async function collectGarbage() {
      // Flush Vue dev's 3s late-devtools event buffer (which stays active under
      // happy-dom because its userAgent does not contain "jsdom").
      const replay = (globalThis as any).__VUE_DEVTOOLS_HOOK_REPLAY__
      if (replay) {
        const noop = () => {}
        const hook = {
          emit: noop,
          on: noop,
          once: noop,
          off: noop,
          appRecords: [],
        }
        replay.forEach((cb: (h: typeof hook) => void) => cb(hook))
        ;(globalThis as any).__VUE_DEVTOOLS_HOOK_REPLAY__ = null
      }
      // Yield a macrotask so WeakRef.deref() KeepDuringJob entries clear.
      await new Promise(resolve => setTimeout(resolve, 0))
      v8.setFlagsFromString('--expose-gc')
      const gc = runInNewContext('gc') as () => void
      gc()
    }

    // Create WeakRef in its own synchronous frame so the async test's suspended
    // register file does not retain the temporary DOM element reference.
    const captureElement = (selector: string) => {
      const el = host.querySelector(selector)!
      return new WeakRef(el)
    }

    it.each([
      ['default outlet', '<RouterView />'],
      [
        'v-slot outlet',
        `<RouterView v-slot="{ Component }">
          <component :is="Component" />
        </RouterView>`,
      ],
      [
        'v-slot with v-if',
        `<RouterView v-slot="{ Component }">
          <component v-if="Component" :is="Component" />
        </RouterView>`,
      ],
    ])(
      'releases previous Vapor route components on navigation (%s)',
      async (_, template) => {
        const { go } = await setup(
          [
            { path: '/a', component: staticPage('A') },
            { path: '/b', component: staticPage('B') },
          ],
          template
        )
        await go('/a')
        const refA = captureElement('p')
        expect(host.querySelector('p')?.textContent).toBe('A')

        await go('/b')
        expect(dom()).toBe('B')
        await go('/a')
        await go('/b')
        await collectGarbage()

        expect(refA.deref()).toBeUndefined()
      }
    )

    it('releases evicted KeepAlive route components', async () => {
      const { go } = await setup(
        [
          { path: '/a', component: staticPage('A') },
          { path: '/b', component: staticPage('B') },
          { path: '/c', component: staticPage('C') },
        ],
        `<RouterView v-slot="{ Component }">
          <KeepAlive :max="1"><component :is="Component" /></KeepAlive>
        </RouterView>`
      )
      await go('/a')
      const refA = captureElement('p')
      expect(host.querySelector('p')?.textContent).toBe('A')

      // Navigating to /b evicts /a from KeepAlive (max=1); /c clears any slot
      await go('/b')
      await go('/c')
      expect(dom()).toBe('C')
      await collectGarbage()

      expect(refA.deref()).toBeUndefined()
    })

    it('does not instantiate route components hidden by v-if', async () => {
      let setups = 0
      const A = defineVaporComponent({
        setup() {
          setups++
        },
        render: compileVapor('<p>A</p>'),
      })
      const show = ref(false)
      const { go } = await setup(
        [
          { path: '/a', component: A },
          { path: '/b', component: staticPage('B') },
        ],
        `<RouterView v-slot="{ Component }">
          <component v-if="Component && show" :is="Component" />
        </RouterView>`,
        () => ({ show })
      )
      await go('/a')
      expect(setups).toBe(0)

      show.value = true
      await nextTick()
      expect(setups).toBe(1)
      expect(dom()).toBe('A')
    })

    it.each([
      ['default outlet', '<RouterView />'],
      [
        'v-slot with v-if',
        `<RouterView v-slot="{ Component }">
          <component v-if="Component" :is="Component" />
        </RouterView>`,
      ],
    ])(
      'releases previous VDOM route components with vaporInteropPlugin (%s)',
      async (_, template) => {
        let setups = 0
        const Vdom = (name: string) =>
          defineComponent({
            setup() {
              setups++
              return () => h('p', name)
            },
          })
        const router = createRouter({
          history: createMemoryHistory(),
          routes: [
            { path: '/a', component: Vdom('A') },
            { path: '/b', component: Vdom('B') },
          ],
        })
        app = createVaporApp(
          defineVaporComponent({ render: compileVapor(template) })
        )
        app.use(vaporInteropPlugin).use(router)
        app.component('RouterView', RouterView)
        app.mount(host)

        await router.push('/a')
        await nextTick()
        const refA = captureElement('p')
        expect(host.querySelector('p')?.textContent).toBe('A')
        expect(setups).toBe(1)

        await router.push('/b')
        await nextTick()
        expect(dom()).toBe('B')
        expect(setups).toBe(2)
        await collectGarbage()

        expect(refA.deref()).toBeUndefined()
      }
    )

    it('releases evicted VDOM KeepAlive route components with vaporInteropPlugin', async () => {
      let setupsA = 0
      const Vdom = (name: string, onSetup?: () => void) =>
        defineComponent({
          setup() {
            onSetup?.()
            return () => h('p', name)
          },
        })
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/a', component: Vdom('A', () => setupsA++) },
          { path: '/b', component: Vdom('B') },
          { path: '/c', component: Vdom('C') },
        ],
      })
      app = createVaporApp(
        defineVaporComponent({
          render: compileVapor(`<RouterView v-slot="{ Component }">
            <KeepAlive :max="2"><component :is="Component" /></KeepAlive>
          </RouterView>`),
        })
      )
      app.use(vaporInteropPlugin).use(router)
      app.component('RouterView', RouterView)
      app.component('KeepAlive', VaporKeepAlive)
      app.mount(host)

      await router.push('/a')
      await nextTick()
      const refA = captureElement('p')
      expect(host.querySelector('p')?.textContent).toBe('A')
      expect(setupsA).toBe(1)

      // Toggle /b -> /a (KeepAlive cache hit) -> /b -> /c (evicts /a)
      await router.push('/b')
      await nextTick()
      await router.push('/a')
      await nextTick()
      expect(setupsA).toBe(1)
      expect(dom()).toBe('A')
      await router.push('/b')
      await nextTick()
      await router.push('/c')
      await nextTick()
      expect(dom()).toBe('C')
      await collectGarbage()

      expect(refA.deref()).toBeUndefined()
    })

    it.each(['out-in', 'in-out'])(
      'preserves leave guards after Transition %s switches to a reused component',
      async mode => {
        const leave = vi.fn()
        const Shared = page('S', undefined, () => onBeforeRouteLeave(leave))
        const { go } = await setup(
          [
            { path: '/a', component: staticPage('A') },
            { path: '/x', component: Shared },
            { path: '/y', component: Shared },
            { path: '/other', component: staticPage('Other') },
          ],
          `<RouterView v-slot="{ Component }">
            <Transition mode="${mode}"><component :is="Component" /></Transition>
          </RouterView>`
        )
        await go('/a')
        await vi.waitFor(() => expect(dom()).toBe('A'))
        await go('/x')
        await vi.waitFor(() => expect(dom()).toBe('S /x'))
        await go('/y')
        await vi.waitFor(() => expect(dom()).toBe('S /y'))
        expect(leave).toHaveBeenCalledTimes(1)
        await go('/other')
        await vi.waitFor(() => expect(dom()).toBe('Other'))
        expect(leave).toHaveBeenCalledTimes(2)
      }
    )
  })
})
