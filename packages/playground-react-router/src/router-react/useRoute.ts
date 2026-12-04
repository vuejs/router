import { useCallback, useSyncExternalStore } from 'react'
import { watch } from 'vue'
import type { RouteLocationNormalizedLoaded, RouteMap } from 'vue-router'
import { useRouter } from './context'

/**
 * Returns the current route. Re-renders when it changes. Pass a route name to
 * narrow the type, like `useRoute()` in vue-router.
 */
export function useRoute<Name extends keyof RouteMap = keyof RouteMap>(
  _name?: Name
): RouteLocationNormalizedLoaded<Name | RouteMap[Name]['childrenNames']> {
  const router = useRouter()
  const subscribe = useCallback(
    (onChange: () => void) =>
      // sync: React reads the snapshot itself
      watch(router.currentRoute, onChange, { flush: 'sync' }),
    [router]
  )
  return useSyncExternalStore<any>(
    subscribe,
    () => router.currentRoute.value,
    () => router.currentRoute.value
  )
}
