import { createRouterError, ErrorTypes } from '../errors'
import type { NavigationFailure, NavigationRedirectError } from '../errors'
import { diagnostics } from '../diagnostics'
import {
  canOnlyBeCalledOnce,
  withDeprecationWarning,
} from '../navigationGuards'
import type {
  NavigationGuardNext,
  NavigationGuardNextCallback,
  RouteLocationRaw,
} from '../typed-routes'
import type {
  EXPERIMENTAL_NavigationGuard,
  EXPERIMENTAL_RouteLocationNormalized,
} from './route-location'
import type { EXPERIMENTAL_RouteRecordNormalized } from './router'
import type { Lazy, RouteComponent } from '../types'
import { isRouteLocation } from '../types'
import { isESModule, isRouteComponent } from '../utils'

// TODO: in v6, remove the classic guardToPromiseFn() and
// extractComponentsGuards() and keep these

/**
 * Turns a navigation guard into a function that returns a promise. Without the
 * Options API data of the classic `guardToPromiseFn()`.
 *
 * @param guard - guard to call
 * @param to - target location
 * @param from - current location
 * @param onNextCallback - called with functions passed to `next()` or returned
 * by the guard. Used by `beforeRouteEnter()`
 *
 * @internal
 */
export function guardToPromiseFn(
  guard: EXPERIMENTAL_NavigationGuard,
  to: EXPERIMENTAL_RouteLocationNormalized,
  from: EXPERIMENTAL_RouteLocationNormalized,
  onNextCallback?: (callback: NavigationGuardNextCallback) => void
): () => Promise<void> {
  return () =>
    new Promise((resolve, reject) => {
      const next: NavigationGuardNext = (
        valid?: boolean | RouteLocationRaw | NavigationGuardNextCallback | Error
      ) => {
        if (valid === false) {
          reject(
            createRouterError<NavigationFailure>(
              ErrorTypes.NAVIGATION_ABORTED,
              // TODO(v6): failures are typed with the classic locations
              { from, to } as never
            )
          )
        } else if (valid instanceof Error) {
          reject(valid)
        } else if (isRouteLocation(valid)) {
          reject(
            createRouterError<NavigationRedirectError>(
              ErrorTypes.NAVIGATION_GUARD_REDIRECT,
              { from: to, to: valid } as never
            )
          )
        } else {
          if (onNextCallback && typeof valid === 'function') {
            onNextCallback(valid)
          }
          resolve()
        }
      }

      // Promise.resolve() handles both async and sync guards
      const guardReturn = guard(
        to,
        from,
        __DEV__
          ? withDeprecationWarning(canOnlyBeCalledOnce(next, to, from))
          : next
      )
      let guardCall = Promise.resolve(guardReturn)

      if (guard.length < 3) guardCall = guardCall.then(next)
      if (__DEV__ && guard.length > 2) {
        const guardInfo = { name: guard.name, guard: guard.toString() }
        if (typeof guardReturn === 'object' && 'then' in guardReturn) {
          guardCall = guardCall.then(resolvedValue => {
            // @ts-expect-error: _called is added at canOnlyBeCalledOnce
            if (!next._called) {
              diagnostics.VUE_ROUTER_R0023(guardInfo)
              return Promise.reject(new Error('Invalid navigation guard'))
            }
            return resolvedValue
          })
        } else if (guardReturn !== undefined) {
          // @ts-expect-error: _called is added at canOnlyBeCalledOnce
          if (!next._called) {
            diagnostics.VUE_ROUTER_R0023(guardInfo)
            reject(new Error('Invalid navigation guard'))
            return
          }
        }
      }
      guardCall.catch(err => reject(err))
    })
}

/**
 * Starts loading the lazy components of entering records. Returns functions
 * that wait for each component and replace the lazy function in the record.
 *
 * @param records - entering records
 *
 * @internal
 */
export function loadRecordsComponents(
  records: EXPERIMENTAL_RouteRecordNormalized[]
): Array<() => Promise<void>> {
  const loaders: Array<() => Promise<void>> = []

  for (const record of records) {
    let recordLabel = ''
    if (__DEV__) {
      recordLabel =
        record.name == null
          ? 'an unnamed group record'
          : `route "${String(record.name)}"`
    }
    for (const name in record.components) {
      let rawComponent = record.components[name]
      if (__DEV__) {
        if (
          !rawComponent ||
          (typeof rawComponent !== 'object' &&
            typeof rawComponent !== 'function')
        ) {
          diagnostics.VUE_ROUTER_R0027({
            name,
            record: recordLabel,
            received: String(rawComponent),
          })
          // the warning makes sure the message isn't missed
          throw new Error('Invalid route component')
        } else if ('then' in rawComponent) {
          // import('./component.vue') instead of () => import('./component.vue')
          diagnostics.VUE_ROUTER_R0028({ name, record: recordLabel })
          const promise = rawComponent
          rawComponent = () => promise
        } else if (
          (rawComponent as any).__asyncLoader &&
          // warn only once per component
          !(rawComponent as any).__warnedDefineAsync
        ) {
          ;(rawComponent as any).__warnedDefineAsync = true
          diagnostics.VUE_ROUTER_R0029({ name, record: recordLabel })
        }
      }

      if (!isRouteComponent(rawComponent)) {
        // start requesting the chunk already
        let componentPromise: Promise<
          RouteComponent | null | undefined | void
        > = (rawComponent as Lazy<RouteComponent>)()

        if (__DEV__ && !('catch' in componentPromise)) {
          diagnostics.VUE_ROUTER_R0030({ name, record: recordLabel })
          componentPromise = Promise.resolve(componentPromise as RouteComponent)
        }

        loaders.push(() =>
          componentPromise.then(resolved => {
            if (!resolved)
              throw new Error(
                `Couldn't resolve component "${name}" at "${record.path}"`
              )
            // keep the resolved module for plugins like data loaders
            record.mods[name] = resolved
            record.components![name] = isESModule(resolved)
              ? resolved.default
              : resolved
          })
        )
      }
    }
  }

  return loaders
}
