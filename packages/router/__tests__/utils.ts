import type {
  RouteRecordMultipleViews,
  MatcherLocation,
  RouteComponent,
  RouteRecordRaw,
} from '../src/types'
import type { ComponentOptions, ComponentPublicInstance } from 'vue'
import { h } from 'vue'
import type { RouterOptions, Router } from '../src/router'
import type { RouteRecordNormalized } from '../src/matcher/types'
import type {
  RouteLocationNormalized,
  _RouteRecordProps,
} from '../src/typed-routes'
import { createWebHistory } from '../src/history/html5'
import { createRouter } from '../src/router'
import { RouterView } from '../src/RouterView'
import { type EXPERIMENTAL_Router } from '../src/experimental'

export const tick = (time?: number) =>
  new Promise(resolve => {
    if (time) setTimeout(resolve, time)
    else process.nextTick(resolve)
  })

export async function ticks(n: number) {
  for (let i = 0; i < n; i++) {
    await tick()
  }
}

export const delay = (t: number) => new Promise(r => setTimeout(r, t))

export function nextNavigation(router: Router | EXPERIMENTAL_Router) {
  return new Promise((resolve, reject) => {
    let removeAfter = router.afterEach((_to, _from, failure) => {
      removeAfter()
      removeError()
      resolve(failure)
    })
    let removeError = router.onError(err => {
      removeAfter()
      removeError()
      reject(err)
    })
  })
}

export interface RouteRecordViewLoose extends Pick<
  RouteRecordMultipleViews,
  'path' | 'name' | 'meta' | 'beforeEnter'
> {
  leaveGuards?: any
  updateGuards?: any
  instances: Record<string, any>
  enterCallbacks: Record<string, Function[]>
  props: Record<string, _RouteRecordProps>
  aliasOf: RouteRecordNormalized | RouteRecordViewLoose | undefined
  children?: RouteRecordRaw[]
  components: Record<string, RouteComponent> | null | undefined
}

// @ts-expect-error we are intentionally overriding the type
export interface RouteLocationNormalizedLoose extends RouteLocationNormalized {
  name: string | symbol | null | undefined
  path: string
  // record?
  params: any
  redirectedFrom?: Partial<MatcherLocation>
  meta: any
  matched: Partial<RouteRecordViewLoose>[]
}

export interface MatcherLocationNormalizedLoose {
  name: string
  path: string
  // record?
  params: any
  redirectedFrom?: Partial<MatcherLocation>
  meta: any
  matched: Partial<RouteRecordViewLoose>[]
  instances: Record<string, any>
}

/**
 * In-component leave and update guards only run for mounted views. Fakes the
 * instances of the current route so tests do not have to render it.
 */
export function simulateMountedViews(router: Router) {
  for (const record of router.currentRoute.value.matched) {
    record.instances.default = {} as ComponentPublicInstance
  }
}

export const components = {
  Home: { render: () => h('div', {}, 'Home') },
  Foo: { render: () => h('div', {}, 'Foo') },
  Bar: { render: () => h('div', {}, 'Bar') },
  User: {
    props: {
      id: {
        default: 'default',
      },
    },
    render() {
      return h('div', {}, 'User: ' + this.id)
    },
  } as ComponentOptions,
  WithProps: {
    props: {
      id: {
        default: 'default',
      },
      other: {
        default: 'other',
      },
    },
    render() {
      return h('div', {}, `id:${this.id};other:${this.other}`)
    },
  } as RouteComponent,
  Nested: {
    render: () => {
      return h('div', {}, [
        h('h2', {}, 'Nested'),
        RouterView ? h(RouterView) : [],
      ])
    },
  },
  BeforeLeave: {
    render: () => h('div', {}, 'before leave'),
    beforeRouteLeave(_to, _from) {},
  } as RouteComponent,
}

export function newRouter(
  options: Partial<RouterOptions> & { routes: RouteRecordRaw[] }
) {
  return createRouter({
    history: options.history || createWebHistory(),
    ...options,
  })
}
