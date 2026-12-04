import { useContext, useEffect, useRef } from 'react'
import type { NavigationGuard } from 'vue-router'
import { MatchedRecordContext } from './context'

function useRecordGuard(
  type: 'leaveGuards' | 'updateGuards',
  guard: NavigationGuard
) {
  const record = useContext(MatchedRecordContext)
  // keep the latest guard without re-registering it
  const guardRef = useRef(guard)
  guardRef.current = guard

  useEffect(() => {
    if (!record) {
      console.warn(`No active route record to add ${type} to.`)
      return
    }
    // no declared params: the router waits for `next()` if `length > 2`
    const registered = ((...args: Parameters<NavigationGuard>) =>
      guardRef.current(...args)) as NavigationGuard
    record[type].add(registered)
    return () => {
      record[type].delete(registered)
    }
  }, [record, type])
}

/**
 * Like `onBeforeRouteLeave()`: runs when the route of the closest RouterView
 * is about to be left.
 */
export function useBeforeRouteLeave(guard: NavigationGuard) {
  useRecordGuard('leaveGuards', guard)
}

/**
 * Like `onBeforeRouteUpdate()`: runs when the route of the closest RouterView
 * changes but the record stays (e.g. a param change).
 */
export function useBeforeRouteUpdate(guard: NavigationGuard) {
  useRecordGuard('updateGuards', guard)
}
