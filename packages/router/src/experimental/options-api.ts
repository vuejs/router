import {
  inject,
  onActivated,
  onMounted,
  watch,
  type App,
  type ComponentPublicInstance,
  type ComputedRef,
} from 'vue'
import { diagnostics } from '../diagnostics'
import { matchedRouteKey } from '../injectionSymbols'
import { getOptionGuard, registerGuard } from '../navigationGuards'
import type { RouteRecordNormalized } from '../matcher/types'
import type {
  NavigationGuardNextCallback,
  RouteLocationNormalized,
} from '../typed-routes'
import type { RouteComponent } from '../types'
import { guardToPromiseFn } from './navigation-guards'
import type {
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouteRecordNormalized,
} from './router'

/**
 * Options passed to the {@link OptionsApiPlugin}.
 */
export interface OptionsApiPluginOptions {
  /**
   * The experimental router instance.
   */
  router: EXPERIMENTAL_Router
}

type EnterCallbacks = Map<
  EXPERIMENTAL_RouteRecordNormalized,
  Record<string, NavigationGuardNextCallback[]>
>

// callbacks passed to next() in beforeRouteEnter(), per navigation
const enterCallbacks = new WeakMap<RouteLocationNormalized, EnterCallbacks>()
// apps that installed the plugin, per router. Apps can share a router, e.g.
// micro frontends
const routerApps = new WeakMap<EXPERIMENTAL_Router, Set<App>>()

/**
 * Adds the Options API of the router to an app that uses the experimental
 * router: `$router`, `$route`, and the `beforeRouteEnter()`,
 * `beforeRouteUpdate()`, and `beforeRouteLeave()` options of route
 * components.
 *
 * @example
 * ```ts
 * import { OptionsApiPlugin } from 'vue-router/options-api'
 *
 * app.use(router)
 * app.use(OptionsApiPlugin, { router })
 * ```
 */
export function OptionsApiPlugin(
  app: App,
  { router }: OptionsApiPluginOptions
) {
  // without the Options API, Vue ignores mixins and options
  if (!__FEATURE_OPTIONS_API__) {
    if (__DEV__) diagnostics.VUE_ROUTER_R0134()
    return
  }

  // replaces the warning getters of the router
  // TODO: in v6, the router no longer defines them: assign them directly
  Object.defineProperties(app.config.globalProperties, {
    $router: { enumerable: true, value: router },
    $route: { enumerable: true, get: () => router.currentRoute.value },
  })

  let apps = routerApps.get(router)
  if (!apps) {
    const sharedApps = new Set<App>()
    routerApps.set(router, (apps = sharedApps))
    router._enterGuards = (to, from, records) => {
      const callbacks: EnterCallbacks = new Map()
      enterCallbacks.set(to, callbacks)
      let promise = Promise.resolve()
      for (const record of records) {
        for (const name in record.components) {
          const guard = getOptionGuard(
            // lazy components are loaded
            record.components[name] as RouteComponent,
            'beforeRouteEnter'
          )
          if (guard) {
            const run = guardToPromiseFn(guard, to, from, callback => {
              const recordCallbacks = callbacks.get(record) || {}
              callbacks.set(record, recordCallbacks)
              ;(recordCallbacks[name] ||= []).push(callback)
            })
            promise = promise.then(() =>
              sharedApps.values().next().value!.runWithContext(run)
            )
          }
        }
      }
      return promise
    }
  }
  apps.add(app)
  app.onUnmount(() => {
    apps.delete(app)
    if (!apps.size) {
      routerApps.delete(router)
      router._enterGuards = undefined
    }
  })

  app.mixin({
    created(this: ComponentPublicInstance) {
      const type = this.$.type as Record<string, any>
      const { beforeRouteEnter, beforeRouteUpdate, beforeRouteLeave } = type
      if (!beforeRouteEnter && !beforeRouteUpdate && !beforeRouteLeave) return

      const matchedRouteRef = inject(matchedRouteKey, null) as ComputedRef<
        EXPERIMENTAL_RouteRecordNormalized | undefined
      > | null
      const isView = (
        record: EXPERIMENTAL_RouteRecordNormalized | undefined,
        name: string
      ) => {
        const component = record?.components?.[name] as any
        return (
          !!component && (component === type || component.__vccOpts === type)
        )
      }
      const record = matchedRouteRef?.value
      if (!record) return

      // find the RouterView that renders this instance: ancestors up to it
      // share its matched record (provides is internal)
      let view: any = this.$
      while (view.parent?.provides[matchedRouteKey] === matchedRouteRef) {
        view = view.parent
      }
      // the same component can be in multiple named views
      const getName = () => view.props.name as string
      if (!isView(record, getName())) return

      const guardsRecordRef = matchedRouteRef as unknown as ComputedRef<
        RouteRecordNormalized | undefined
      >
      if (beforeRouteLeave) {
        registerGuard(
          guardsRecordRef,
          'leaveGuards',
          beforeRouteLeave.bind(this)
        )
      }
      if (beforeRouteUpdate) {
        registerGuard(
          guardsRecordRef,
          'updateGuards',
          beforeRouteUpdate.bind(this)
        )
      }

      if (beforeRouteEnter) {
        const callEnterCallbacks = () => {
          const record = matchedRouteRef.value
          const name = getName()
          const recordCallbacks =
            record && enterCallbacks.get(router.currentRoute.value)?.get(record)
          const callbacks = recordCallbacks?.[name]
          if (callbacks && isView(record, name)) {
            // only once per navigation
            delete recordCallbacks[name]
            callbacks.forEach(callback => callback(this))
          }
        }
        onMounted(callEnterCallbacks)
        // KeepAlive
        onActivated(callEnterCallbacks)
        // view reused by another record
        watch(matchedRouteRef, callEnterCallbacks, { flush: 'post' })
      }
    },
  })
}
