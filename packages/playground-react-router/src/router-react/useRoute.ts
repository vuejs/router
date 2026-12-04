import { useCallback, useSyncExternalStore } from 'react'
import { watch } from 'vue'
import { useRouter } from './context'

/**
 * Returns the current route. Re-renders when it changes.
 */
export function useRoute() {
  const router = useRouter()
  const subscribe = useCallback(
    (onChange: () => void) =>
      // sync: React reads the snapshot itself
      watch(router.currentRoute, onChange, { flush: 'sync' }),
    [router]
  )
  return useSyncExternalStore(
    subscribe,
    () => router.currentRoute.value,
    () => router.currentRoute.value
  )
}
