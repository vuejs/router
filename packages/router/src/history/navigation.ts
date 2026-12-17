import type {
  EXPERIMENTAL_RouterHistory,
  NavigationCallback,
  HistoryState,
  HistoryLocation,
} from './common'
import {
  NavigationType,
  NavigationDirection,
  normalizeBase,
  createHref,
} from './common'
import { createCurrentLocation } from './html5'
import {
  invalidateScrollPositions,
  saveScrollPosition,
} from '../scrollBehavior'
import { diagnostics } from '../diagnostics'
import { noop } from '../utils'

/**
 * Creates a history based on the [Navigation
 * API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API)
 * instead of the History API. It behaves like {@link createWebHistory} and
 * works with the same server configuration. The base cannot contain a `#`:
 * use {@link createWebHashHistory} instead.
 *
 * It only has what the router needs. Use the Navigation API directly for the
 * rest: the state passed to `router.push()` is in
 * `navigation.currentEntry.getState()` (`window.history.state` is `null`) and
 * the other entries are in `navigation.entries()`.
 *
 * Browsers without the Navigation API are not supported. Fall back to
 * {@link createWebHistory}:
 *
 * ```ts
 * const history =
 *   'navigation' in window ? createNavigationHistory() : createWebHistory()
 * ```
 *
 * @experimental
 * @param base - optional base, same as {@link createWebHistory}
 */
export function createNavigationHistory(
  base?: string
): EXPERIMENTAL_RouterHistory {
  base = normalizeBase(base)
  const listeners: NavigationCallback[] = []
  // passed by reference to recognize our own navigations
  const info = {}
  let currentLocation = createCurrentLocation(base, location)
  // traversals and fragment navigations are handled by the router, like popstate
  let notify = false
  // key of the entry targeted by `go(delta, false)`
  // TODO: a navigation during the paused traversal desyncs URL and route
  // (aborted in WebKit: stale key; committed later in Chromium/Firefox).
  // Needs the navigator contract: the router should own restoring rejected
  // traversals instead of this pause/resume emulation.
  let pausedKey: string | null = null

  function change(
    to: HistoryLocation,
    data: HistoryState | undefined,
    history: 'push' | 'replace'
  ) {
    // relative to keep the userinfo; `/.` keeps `//`, `/\` or `/\t/` in the path
    const url = '/.' + base + to
    const fromId = navigation.currentEntry!.id
    const { committed, finished } = navigation.navigate(url, {
      state: data,
      history,
      info,
    })
    // Firefox loses the state of navigate() on reload, not this one
    if (data && navigation.currentEntry!.id !== fromId) {
      navigation.updateCurrentEntry({ state: data })
    }
    // a newer navigation aborts this one
    finished!.catch(noop)
    committed!.catch((err: DOMException) => {
      if (err.name === 'AbortError') return
      if (__DEV__) {
        diagnostics.VUE_ROUTER_R0120({ cause: err })
      } else {
        console.error(err)
      }
      location[history === 'replace' ? 'replace' : 'assign'](url)
    })
    currentLocation = to
  }

  function push(to: HistoryLocation, data?: HistoryState) {
    // the forward branch is obsolete
    invalidateScrollPositions(navigation.currentEntry!.index)
    saveScrollPosition(currentLocation)
    change(to, data, 'push')
  }

  function replace(to: HistoryLocation, data?: HistoryState) {
    invalidateScrollPositions(navigation.currentEntry!.index, true)
    if (to !== currentLocation) {
      change(to, data, 'replace')
    } else if (data) {
      navigation.updateCurrentEntry({ state: data })
    }
    // the initial navigation keeps the state, e.g. after a reload
  }

  function go(delta: number, triggerListeners = true) {
    const target =
      delta && navigation.entries()[navigation.currentEntry!.index + delta]
    if (target) {
      if (!triggerListeners) pausedKey = target.key
      const { committed, finished } = navigation.traverseTo(target.key)
      committed!.catch(noop)
      finished!.catch(noop)
    } else {
      // reaches entries of other origins and reloads with 0
      history.go(delta)
    }
  }

  function onNavigate(event: NavigateEvent) {
    const isOwn = event.info === info
    notify = !isOwn && (event.navigationType === 'traverse' || event.hashChange)
    if (isOwn && event.canIntercept) {
      // the router handles scroll and focus
      event.intercept({ scroll: 'manual', focusReset: 'manual' })
    }
  }

  function onCurrentEntryChange(event: NavigationCurrentEntryChangeEvent) {
    if (!notify) return
    notify = false
    const entry = navigation.currentEntry!
    const isPaused = entry.key === pausedKey
    pausedKey = null
    const from = currentLocation
    currentLocation = createCurrentLocation(base!, location)
    if (isPaused) return

    const delta =
      event.navigationType === 'traverse' ? entry.index - event.from.index : 0
    for (const listener of listeners) {
      listener(currentLocation, from, {
        delta,
        type: NavigationType.pop,
        direction: delta
          ? delta > 0
            ? NavigationDirection.forward
            : NavigationDirection.back
          : NavigationDirection.unknown,
      })
    }
  }

  function onPageHide() {
    saveScrollPosition(currentLocation)
  }

  navigation.addEventListener('navigate', onNavigate)
  navigation.addEventListener('currententrychange', onCurrentEntryChange)
  window.addEventListener('pagehide', onPageHide)

  return {
    base,
    get location() {
      return currentLocation
    },
    push,
    replace,
    go,
    listen(callback) {
      listeners.push(callback)
      return () => {
        const index = listeners.indexOf(callback)
        if (index > -1) listeners.splice(index, 1)
      }
    },
    createHref: createHref.bind(null, base),
    destroy() {
      listeners.length = 0
      navigation.removeEventListener('navigate', onNavigate)
      navigation.removeEventListener('currententrychange', onCurrentEntryChange)
      window.removeEventListener('pagehide', onPageHide)
    },
  }
}
