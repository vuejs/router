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

  // callbacks passed to next() in beforeRouteEnter(), per navigation
  const enterCallbacks = new WeakMap<RouteLocationNormalized, EnterCallbacks>()

  // @ts-expect-error: $router is typed with the classic router
  app.config.globalProperties.$router = router
  Object.defineProperty(app.config.globalProperties, '$route', {
    enumerable: true,
    get: () => router.currentRoute.value,
  })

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
          promise = promise.then(() => app.runWithContext(run))
        }
      }
    }
    return promise
  }

  app.mixin({
    created(this: ComponentPublicInstance) {
      const type = this.$.type as Record<string, any>
      const { beforeRouteEnter, beforeRouteUpdate, beforeRouteLeave } = type
      if (!beforeRouteEnter && !beforeRouteUpdate && !beforeRouteLeave) return

      const matchedRouteRef = inject(matchedRouteKey, null) as ComputedRef<
        EXPERIMENTAL_RouteRecordNormalized | undefined
      > | null
      // only route components, not their children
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
      if (
        !record ||
        !Object.keys(record.components || {}).some(name => isView(record, name))
      )
        return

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
          const recordCallbacks =
            record && enterCallbacks.get(router.currentRoute.value)?.get(record)
          for (const name in recordCallbacks) {
            if (isView(record, name)) {
              const callbacks = recordCallbacks[name]
              // only once per navigation
              delete recordCallbacks[name]
              callbacks.forEach(callback => callback(this))
            }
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

  app.onUnmount(() => {
    router._enterGuards = undefined
  })
}
