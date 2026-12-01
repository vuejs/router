/**
 * @vitest-environment happy-dom
 */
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
  watch,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from '../../history/memory'
import { createRouter } from '../../router'
import { useRoute } from '../../useApi'
import type { RouteRecordRaw } from '../../types'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from '../../navigationGuards'
import { viewDepthKey } from '../../injectionSymbols'
import { onRouteRendered } from '../on-route-rendered'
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

    it('keeps keyed views alive separately for a shared component (#2984)', async () => {
      let setups = 0
      const Page = defineVaporComponent({
        name: 'SharedPage',
        props: { name: String },
        setup(props) {
          setups++
          onMounted(() => events.push(`mounted:${props.name}`))
          onActivated(() => events.push(`activated:${props.name}`))
          return { count: ref(0) }
        },
        render: compileVapor(
          `<button @click="count++">{{ name }}:{{ count }}</button>`
        ),
      })
      const { go } = await setup(
        [
          { path: '/a', component: Page, props: { name: 'a' } },
          { path: '/b', component: Page, props: { name: 'b' } },
        ],
        `<RouterView v-slot="{ Component, route }">
          <KeepAlive>
            <component :is="Component" :key="route.fullPath" />
          </KeepAlive>
        </RouterView>`
      )
      await go('/a')
      expect(dom()).toBe('a:0')
      host.querySelector('button')!.click()
      await nextTick()
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('a:2')

      await go('/b')
      expect(dom()).toBe('b:0')
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('b:1')

      await go('/a')
      expect(dom()).toBe('a:2')
      expect(setups).toBe(2)
      expect(events).toContain('activated:a')
      expect(events).not.toContain('mounted:a')

      await go('/b')
      expect(dom()).toBe('b:1')
      expect(setups).toBe(2)
    })

    it('respects KeepAlive include with keyed RouterView', async () => {
      const Kept = page('Kept', `<button @click="count++">{{ count }}</button>`)
      const Dropped = page(
        'Dropped',
        `<button @click="count++">{{ count }}</button>`
      )
      const { go } = await setup(
        [
          { path: '/k', component: Kept },
          { path: '/d', component: Dropped },
        ],
        `<RouterView v-slot="{ Component, route }">
          <KeepAlive include="Kept">
            <component :is="Component" :key="route.fullPath" />
          </KeepAlive>
        </RouterView>`
      )
      await go('/k')
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('1')
      await go('/d')
      host.querySelector('button')!.click()
      await nextTick()
      expect(dom()).toBe('1')
      await go('/k')
      expect(dom()).toBe('1')
      await go('/d')
      expect(dom()).toBe('0')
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

    it('keeps cached route props isolated across unmatched routes and deactivations', async () => {
      const seenA: Array<string | undefined> = []
      const PageA = defineVaporComponent({
        props: { label: String },
        setup(props) {
          watch(
            () => props.label,
            val => seenA.push(val),
            { immediate: true }
          )
        },
        render: compileVapor('<p>A:{{ $props.label }}</p>'),
      })
      const PageB = defineVaporComponent({
        props: { label: String },
        render: compileVapor('<p>B:{{ $props.label }}</p>'),
      })
      const { go, router } = await setup(
        [
          { path: '/a', component: PageA, props: { label: 'a' } },
          { path: '/b', component: PageB, props: { label: 'b' } },
        ],
        `<RouterView v-slot="{ Component }">
          <KeepAlive><component v-if="Component" :is="Component" /></KeepAlive>
        </RouterView>`
      )
      await go('/a')
      expect(dom()).toBe('A:a')
      await go('/b')
      expect(dom()).toBe('B:b')
      await router.push('/nope')
      await nextTick()
      await nextTick()
      expect(seenA).toEqual(['a'])
      await go('/a')
      expect(dom()).toBe('A:a')
      expect(seenA).toEqual(['a'])
    })

    it('exposes VDOM route component API and restores ref/onRouteRendered across KeepAlive', async () => {
      const enterCalls: string[] = []
      const VdomA = defineComponent({
        name: 'VdomA',
        beforeRouteEnter(_to, _from, next) {
          next(vm => {
            enterCalls.push((vm as any).id)
          })
        },
        setup(_props, { expose }) {
          trackNavigations()
          onActivated(() => events.push('activated:VdomA'))
          expose(Object.freeze({ id: 'A', msg: 'hi' }))
          return () => h('p', 'VdomA')
        },
      })
      const VdomB = defineComponent({
        name: 'VdomB',
        setup(_props, { expose }) {
          trackNavigations()
          expose({ id: 'B' })
          return () => h('p', 'VdomB')
        },
      })
      const view = ref()
      const history = createMemoryHistory()
      const router = createRouter({
        history,
        routes: [
          { path: '/a', component: VdomA },
          { path: '/b', component: VdomB },
        ],
      })
      app = createVaporApp(
        defineVaporComponent({
          setup: () => ({ view }),
          render: compileVapor(
            `<RouterView v-slot="{ Component }">
              <KeepAlive><component :is="Component" ref="view" /></KeepAlive>
            </RouterView>`
          ),
        })
      )
      app.use(vaporInteropPlugin).use(router)
      app.component('RouterView', RouterView)
      app.component('KeepAlive', VaporKeepAlive)
      app.mount(host)

      await router.push('/a')
      await nextTick()
      await nextTick()
      expect(view.value.msg).toBe('hi')

      events = []
      await router.push('/b')
      await nextTick()
      await nextTick()
      expect(view.value.id).toBe('B')

      events = []
      await router.push('/a')
      await nextTick()
      await nextTick()
      expect(view.value.msg).toBe('hi')
      expect(Object.keys(view.value)).toEqual(['id', 'msg'])
      expect(enterCalls).toEqual(['A', 'A'])
      expect(events).toEqual(['activated:VdomA', 'settled:0:/a dom="VdomA"'])
    })

    it('updates cached route props before descendant onActivated hooks', async () => {
      const User = defineVaporComponent({
        props: { id: String },
        setup(props) {
          onActivated(() => events.push(`activated:${props.id}`))
        },
        render: compileVapor('<p>U:{{ $props.id }}</p>'),
      })
      const { go } = await setup(
        [
          { path: '/user/:id', component: User, props: true },
          { path: '/other', component: staticPage('Other') },
        ],
        `<RouterView v-slot="{ Component }">
          <KeepAlive><component :is="Component" /></KeepAlive>
        </RouterView>`
      )
      await go('/user/1')
      expect(dom()).toBe('U:1')
      await go('/other')
      await go('/user/2')
      expect(dom()).toBe('U:2')
      expect(events).toContain('activated:2')
    })

    it('refreshes route props when RouterView name changes', async () => {
      const Shared = defineVaporComponent({
        props: { label: String },
        render: compileVapor('<p>{{ $props.label }}</p>'),
      })
      const viewName = ref('default')
      const { go } = await setup(
        [
          {
            path: '/s',
            components: { default: Shared, aside: Shared },
            props: { default: { label: 'main' }, aside: { label: 'side' } },
          },
        ],
        '<RouterView :name="viewName" />',
        () => ({ viewName })
      )
      await go('/s')
      expect(dom()).toBe('main')
      viewName.value = 'aside'
      await nextTick()
      await nextTick()
      expect(dom()).toBe('side')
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
})
