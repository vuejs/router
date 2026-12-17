import type {
  App,
  EffectScope,
  FunctionPlugin,
  InjectionKey,
  MaybeRefOrGetter,
} from 'vue'
import {
  getCurrentScope,
  inject,
  onActivated,
  onDeactivated,
  onMounted,
  onScopeDispose,
  provide,
  toValue,
} from 'vue'
import { diagnostics } from '../diagnostics'
import { ErrorTypes, isNavigationFailure } from '../errors'
import { START_LOCATION_NORMALIZED } from '../location'
import type { RouteLocationNormalized, RouteMap } from '../typed-routes'
import type { Router } from '../router'
import type { RouterHistory } from '../history/common'
import { noop, toValueWithArgs } from '../utils'
import type { EXPERIMENTAL_Router } from './router'
import { onRouteRendered } from './on-route-rendered'

/**
 * Saved position for one property of {@link ScrollRestorationSessionEntry}.
 * Similar to native `ScrollToOptions` but with an additional `el` property to
 * allow scrolling to a specific element on the page.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/ScrollToOptions
 */
export interface ScrollRestorationPosition {
  /**
   * A valid CSS selector. Note some characters must be escaped in id
   * selectors (https://mathiasbynens.be/notes/css-escapes).
   *
   * Here are a few examples:
   *
   * - `.title`
   * - `.content:first-child`
   * - `#marker`
   * - `#marker\~with\~symbols`
   * - `#marker.with.dot`: selects `class="with dot" id="marker"`, not
   *   `id="marker.with.dot"`
   */
  el?: string

  /**
   * Top offset in pixels to scroll to. If `el` is provided, this is the offset
   * from the top of the element.
   */
  top?: number

  /**
   * Left offset in pixels to scroll to. If `el` is provided, this is the
   * offset from the left of the element.
   */
  left?: number

  /**
   * Defines the transition animation. Defaults to `auto`.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/API/ScrollToOptions/behavior
   */
  behavior?: ScrollBehavior
}

/**
 * Scroll positions saved to `sessionStorage`. The explicit `default` key
 * provides an autocomplete suggestion, while other keys allow multiple named
 * positions for the page.
 */
export interface ScrollRestorationSessionEntry {
  /**
   * Default scroll position saved for the page.
   */
  default?: ScrollRestorationPosition

  /**
   * Scroll positions for different elements on the page.
   */
  [id: string]: ScrollRestorationPosition | undefined
}

/**
 * History entry of a route, passed to `key`. A subset of the Navigation API
 * `NavigationHistoryEntry`.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/NavigationHistoryEntry
 */
export interface ScrollRestorationHistoryEntry {
  // TODO: use `NavigationHistoryEntry.key` with the Navigation API
  /**
   * Identifies the entry. With the History API, it is the position of the
   * entry in the history, which a new entry can reuse after Back. It is the
   * `NavigationHistoryEntry.key` with `createNavigationHistory()` and an
   * empty string with `createMemoryHistory()`.
   */
  key: string
}

/**
 * Context of the navigation passed to `restore`.
 */
export interface ScrollRestorationContext<
  Name extends keyof RouteMap = keyof RouteMap,
> {
  /**
   * The route being displayed.
   */
  to: RouteLocationNormalized<Name>

  /**
   * The previously displayed route. It is `START_LOCATION` for the first
   * displayed route, also after navigations that finish before the app is
   * mounted.
   */
  from: RouteLocationNormalized

  /**
   * How the navigation happened, with the names of the Navigation API:
   * `traverse` for Back, Forward, and `router.go()`, `push` otherwise. The
   * first navigation is always a `push`: the History API cannot tell a reload.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/navigationType
   */
  navigationType: 'push' | 'traverse'
}

/**
 * Options for the {@link ScrollRestoration} plugin.
 */
export interface ScrollRestorationPluginOptions extends UseScrollRestorationOptions {
  /**
   * Router instance, must be passed because this plugin is installed before
   * the router.
   */
  router: EXPERIMENTAL_Router | Router

  /**
   * Prefix used for entries written to `sessionStorage`. Cannot be empty.
   *
   * @defaultValue `vue:scroll:`
   */
  storageKeyPrefix?: string

  /**
   * Registers capture triggers when the plugin is installed.
   * Replaces all default triggers, including capture after navigation.
   *
   * `capture(route?)` saves all active registrations for the supplied route,
   * which defaults to the current route. Use `signal`
   * to remove listeners or cancel pending work when the app is unmounted.
   * A function that registers no listeners allows manual capture.
   *
   * @defaultValue {@link SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT}
   */
  setupListeners?: (
    capture: (route?: RouteLocationNormalized) => void,
    signal: AbortSignal,
    // the locations follow `TypesConfig['Router']`
    router: Router
  ) => void

  capture: NonNullable<UseScrollRestorationOptions['capture']>
  restore: NonNullable<UseScrollRestorationOptions['restore']>
}

/**
 * Options for `useScrollRestoration()`.
 *
 * @see {@link useScrollRestoration}
 */
export interface UseScrollRestorationOptions<
  Name extends keyof RouteMap = keyof RouteMap,
> {
  /**
   * A key, derived from the route and its history entry, that is used to
   * store the scroll position. By default, it is
   * `entry.key + to.path + to.hash`: each history entry has its own position,
   * like in browsers. Use `to => to.path + to.hash` to share a position
   * between all visits of a page.
   * All calls with the same key share one saved entry. When a call and a
   * nested call (e.g. a layout and its page) resolve to the same key, only
   * the nested call captures and restores. Other calls active at the same time
   * should use different keys, one per scroll container: with the same key,
   * each one captures and restores, and the last capture wins.
   */
  key?:
    | string
    | ((
        to: RouteLocationNormalized<Name>,
        entry: ScrollRestorationHistoryEntry
      ) => string)

  /**
   * Synchronously captures all positions that must be saved for this page.
   * Returning `null` removes the previously saved entry.
   */
  capture?: () => ScrollRestorationSessionEntry | null

  /**
   * Synchronously restores all positions previously returned by `capture`.
   * The context can be used to handle a hash or the navigation type.
   * Unless `manual` is enabled, it runs after each navigation, once the new
   * route is displayed.
   *
   * @see {@link onRouteRendered}
   */
  restore?: (
    saved: ScrollRestorationSessionEntry | null | undefined,
    context: ScrollRestorationContext<Name>
  ) => void

  /**
   * If this resolves to true, the returned `scroll()` must be manually invoked
   * to restore the scroll. Capture still happens automatically. This is useful
   * when the content is not displayed immediately after navigation, for
   * example when using an animation or a virtualized list.
   */
  manual?: MaybeRefOrGetter<boolean>
}

/**
 * Captures the current window scroll position for default scroll restoration.
 *
 * @returns the saved entry or `null` if the browser handles scroll restoration
 * itself (`history.scrollRestoration !== 'manual'`)
 *
 * @see {@link ScrollRestoration}
 */
export const SCROLL_RESTORATION_CAPTURE_DEFAULT =
  (): ScrollRestorationSessionEntry | null =>
    history.scrollRestoration === 'manual'
      ? {
          default: {
            left: window.scrollX,
            top: window.scrollY,
          },
        }
      : null

/**
 * Restores the saved window position, scrolls to the route hash target, or
 * scrolls to the top. On the first displayed route, without a saved position
 * or hash target, it keeps the current position.
 *
 * Like native navigations, the scroll to the hash target follows the CSS
 * `scroll-behavior`, `scroll-margin`, and `scroll-padding`, while other
 * scrolls are instant unless the saved position has a `behavior`.
 *
 * @see {@link ScrollRestoration}
 */
export function SCROLL_RESTORATION_RESTORE_DEFAULT(
  saved: ScrollRestorationSessionEntry | null | undefined,
  { to, from }: ScrollRestorationContext
): void {
  const position = saved?.default
  let element: Element | null | undefined

  if (!position) {
    if (to.hash) {
      // TODO(v6): temporary, the experimental router encodes the hash but the
      // stable one decodes it. This code is simplified in v6
      const id = to.hash.slice(1)
      element = document.getElementById(id)
      try {
        element ||= document.getElementById(decodeURIComponent(id))
      } catch {}
    }
    if (element) element.scrollIntoView()
    // the document loads at the top: keep where the user scrolled
    else if (from !== START_LOCATION_NORMALIZED)
      window.scrollTo({ left: 0, top: 0, behavior: 'instant' })
    return
  }

  let options: ScrollToOptions = { behavior: 'instant', ...position }

  if (position.el) {
    const { el } = position
    element = el.startsWith('#')
      ? document.getElementById(el.slice(1))
      : undefined

    /**
     * `id`s can accept pretty much any characters, including CSS combinators
     * like `>` or `~`. It's still possible to retrieve elements using
     * `document.getElementById('~')` but it needs to be escaped when using
     * `document.querySelector('#\\~')` for it to be valid. The only
     * requirements for `id`s are them to be unique on the page and to not be
     * empty (`id=""`). Because of that, when passing an id selector, it should
     * be properly escaped for it to work with `querySelector`. We could check
     * for the id selector to be simple (no CSS combinators `+ >~`) but that
     * would make things inconsistent since they are valid characters for an
     * `id` but would need to be escaped when using `querySelector`, breaking
     * their usage and ending up in no selector returned. Selectors need to be
     * escaped:
     *
     * - `#1-thing` becomes `#\31 -thing`
     * - `#with~symbols` becomes `#with\\~symbols`
     *
     * - More information about  the topic can be found at
     *   https://mathiasbynens.be/notes/html5-id-class.
     * - Practical example: https://mathiasbynens.be/demo/html5-id
     */
    if (__DEV__ && !element) {
      try {
        const foundEl = document.querySelector(el)
        if (el.startsWith('#') && foundEl) {
          diagnostics.VUE_ROUTER_R0040({ el })
          return
        }
      } catch {
        diagnostics.VUE_ROUTER_R0041({ el })
        return
      }
    }

    element ??= document.querySelector(el)

    if (!element) {
      __DEV__ && diagnostics.VUE_ROUTER_R0042({ el })
      return
    }

    const docRect = document.documentElement.getBoundingClientRect()
    const elRect = element.getBoundingClientRect()

    options = {
      behavior: options.behavior,
      left: elRect.left - docRect.left - (position.left || 0),
      top: elRect.top - docRect.top - (position.top || 0),
    }
  }

  window.scrollTo(options)
}

/**
 * Captures after successful navigation, on pagehide, and when the document becomes hidden.
 * The signal removes all listeners when the app is unmounted.
 *
 * @see {@link ScrollRestorationPluginOptions.setupListeners}
 */
export function SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT(
  capture: (route?: RouteLocationNormalized) => void,
  signal: AbortSignal,
  router: Router
): void {
  // Entries created by the browser (e.g. native hash links) are already
  // scrolled. Histories notify them with no delta, with or without the
  // Navigation API. Accepted gap: a router push during a pending native hash
  // navigation still sees the flag.
  let browserScrolled = false
  signal.addEventListener(
    'abort',
    router.options.history.listen(
      (_to, _from, { delta }) => (browserScrolled = !delta)
    )
  )
  // runs before a native hash link scrolls
  document.addEventListener('click', () => capture(), { capture: true, signal })
  // The DOM still shows `from` until the next render flush.
  const removeAfterEach = router.afterEach((to, from, failure) => {
    if (!failure) {
      // save the browser position so the restore doesn't use an older one
      if (browserScrolled) capture(to)
      else if (from !== START_LOCATION_NORMALIZED) capture(from)
    }
    browserScrolled = false
  })
  signal.addEventListener('abort', removeAfterEach)
  window.addEventListener('pagehide', () => capture(), { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'hidden') capture()
    },
    { signal }
  )
}

/**
 * @internal
 */
type ScrollRestorationRegistration = Required<UseScrollRestorationOptions>

/**
 * Component of a {@link useScrollRestoration} call, linked to the closest
 * ancestor component with a call.
 *
 * @internal
 */
type ScrollRestorationOwner = [
  isMounted: boolean,
  // same for all calls of a component
  scope: EffectScope,
  parent?: ScrollRestorationOwner,
]

const SCROLL_RESTORATION_REGISTRATIONS: InjectionKey<
  [
    registrations: Map<ScrollRestorationRegistration, ScrollRestorationOwner>,
    restore: (
      registration: ScrollRestorationRegistration,
      to?: RouteLocationNormalized
    ) => void,
    isActive: (
      registration: ScrollRestorationRegistration,
      to: RouteLocationNormalized
    ) => boolean,
    // provided again by each component with a call
    owner?: ScrollRestorationOwner,
  ]
> = Symbol()

const SCROLL_RESTORATION_PLUGIN_OPTIONS_DEFAULTS: Required<
  Omit<
    ScrollRestorationPluginOptions,
    | 'router'
    // required settings
    | 'capture'
    | 'restore'
  >
> = {
  storageKeyPrefix: 'vue:scroll:',
  // these should be passed by the user
  // capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  // restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
  key: (to, entry) => entry.key + to.path + to.hash,
  manual: false,
  setupListeners: SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT,
}

const SCROLL_RESTORATION_OPTIONS_KEY: InjectionKey<
  Required<ScrollRestorationPluginOptions>
> = Symbol()

/**
 * Enables component-owned scroll restoration backed by `sessionStorage`.
 * Sets `history.scrollRestoration` to `manual` when `document` is defined, is
 * a noop otherwise (SSR).
 *
 * Must be installed before the router, and the router must be passed in the options.
 *
 * ```ts
 * app.use(ScrollRestoration, {
 *   router,
 *   capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
 *   restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
 * })
 * app.use(router)
 * ```
 */
export const ScrollRestoration: FunctionPlugin<
  [options: ScrollRestorationPluginOptions]
> = typeof document === 'undefined' ? noop : ScrollRestorationClient

// dev only map to warn on wrong usage
let devTrackedCapturedOptions:
  | Map<string, ScrollRestorationRegistration>
  | undefined

function ScrollRestorationClient(
  app: App,
  options: ScrollRestorationPluginOptions
): void {
  const optionsWithDefaults = {
    ...SCROLL_RESTORATION_PLUGIN_OPTIONS_DEFAULTS,
    ...options,
  }
  const { storageKeyPrefix } = optionsWithDefaults
  // the locations follow `TypesConfig['Router']`, like the public types
  const router = optionsWithDefaults.router as Router

  app.provide(SCROLL_RESTORATION_OPTIONS_KEY, optionsWithDefaults)
  const registrations = new Map<
    ScrollRestorationRegistration,
    ScrollRestorationOwner
  >()
  history.scrollRestoration = 'manual'

  // context of the current route
  // TODO: use the Navigation API to also know reloads (`navigation.activation`)
  let context: Omit<ScrollRestorationContext, 'to'> = {
    from: START_LOCATION_NORMALIZED,
    navigationType: 'push',
  }
  let traversing = false
  // history entries of displayed routes, a route can be captured after leaving it
  // TODO: remove the map and getKey() once the Navigation API gives the entry
  // (`NavigationHistoryEntry.key`), e.g. through the router
  const entries = new WeakMap<
    RouteLocationNormalized,
    ScrollRestorationHistoryEntry
  >()
  const setEntry = (route: RouteLocationNormalized) =>
    entries.set(route, {
      // createNavigationHistory() has no state
      key:
        '' +
        ((router.options.history as RouterHistory).state?.position ??
          window.navigation?.currentEntry?.key ??
          ''),
    })
  // the app can be mounted after the initial navigation
  setEntry(router.currentRoute.value)
  const getKey = (
    { key }: ScrollRestorationRegistration,
    route: RouteLocationNormalized
  ) => toValueWithArgs(key, route, entries.get(route) || { key: '' })
  const removeHistoryListener = router.options.history.listen(
    (_to, _from, info) => info.delta && (traversing = true)
  )
  // WebKit doesn't copy it to entries created by fragment navigations
  // https://bugs.webkit.org/show_bug.cgi?id=325987
  const listenersController = new AbortController()
  window.addEventListener(
    'popstate',
    e => e.state || (history.scrollRestoration = 'manual'),
    { signal: listenersController.signal }
  )

  // a nested call with the same key owns it, e.g. a page inside its layout. A
  // pending nested call (async setup) owns the restore but can't capture yet
  function isActive(
    registration: ScrollRestorationRegistration,
    route: RouteLocationNormalized,
    capturing?: boolean
  ): boolean {
    const owner = registrations.get(registration)
    if (!owner?.[0]) return false
    const key = getKey(registration, route)
    // calls of the same component never match: the walk starts at the parent
    for (let [other, parent] of registrations) {
      if ((!capturing || parent[0]) && getKey(other, route) === key) {
        while ((parent = parent[2]!)) if (parent[1] === owner[1]) return false
      }
    }
    return true
  }

  function restoreScroll(
    registration: ScrollRestorationRegistration,
    to: RouteLocationNormalized = router.currentRoute.value
  ) {
    let saved: ScrollRestorationSessionEntry | null | undefined
    let value: string | undefined | null
    // using the sessionStorage can fail in many ways (security, quota, etc.), so we ignore any errors
    try {
      saved =
        (value = sessionStorage[storageKeyPrefix + getKey(registration, to)]) &&
        JSON.parse(value)
    } catch {}
    registration.restore(saved, { ...context, to })
  }

  app.provide(SCROLL_RESTORATION_REGISTRATIONS, [
    registrations,
    restoreScroll,
    isActive,
  ])

  function capture(route: RouteLocationNormalized = router.currentRoute.value) {
    // track for dev warnings
    if (__DEV__) {
      devTrackedCapturedOptions = new Map()
    }
    for (const registration of registrations.keys()) {
      if (!isActive(registration, route, true)) continue
      const key = storageKeyPrefix + getKey(registration, route)
      if (__DEV__) {
        const other = devTrackedCapturedOptions!.get(key)
        // same key with the defaults is harmless: same values
        if (
          other &&
          (other.capture !== registration.capture ||
            other.restore !== registration.restore)
        ) {
          diagnostics.VUE_ROUTER_R0043({
            key: key.slice(storageKeyPrefix.length),
          })
        }
        devTrackedCapturedOptions!.set(key, registration)
      }
      const entry = registration.capture()
      try {
        if (entry) sessionStorage[key] = JSON.stringify(entry)
        else delete sessionStorage[key]
        // blocked storage, full quota, or unserializable entry
      } catch {}
    }
  }

  const removeAfterEach = router.afterEach((to, from, failure) => {
    if (!failure) {
      setEntry(to)
      context = {
        // nothing is displayed before mount, e.g. a replace before `app.mount()`
        from: app._container ? from : START_LOCATION_NORMALIZED,
        navigationType: traversing ? 'traverse' : 'push',
      }
    }
    traversing = false
    // a link to the current hash scrolls to it again, like native links
    if (
      to.hash &&
      isNavigationFailure(failure, ErrorTypes.NAVIGATION_DUPLICATED)
    )
      for (const registration of registrations.keys())
        // `to` is a new object without a history entry, `from` is the same
        // location and has one
        if (!toValue(registration.manual) && isActive(registration, from))
          registration.restore(null, { to, from, navigationType: 'push' })
  })
  optionsWithDefaults.setupListeners(
    capture,
    listenersController.signal,
    router
  )

  app.onUnmount(() => {
    listenersController.abort()
    removeAfterEach()
    removeHistoryListener()
  })
}

/**
 * Returned value of {@link useScrollRestoration}
 *
 * @see {@link useScrollRestoration}
 */
export interface UseScrollRestorationReturns {
  /**
   * Invokes the restoration of scroll. Usually combined with `manual: true`
   */
  scroll: () => void
}

/**
 * Registers scroll capture and restoration for the current component.
 *
 * @returns a `scroll` function that manually restores the saved entry
 */
export const useScrollRestoration: <
  Name extends keyof RouteMap = keyof RouteMap,
>(
  options?: UseScrollRestorationOptions<Name>
) => UseScrollRestorationReturns =
  typeof document === 'undefined'
    ? useScrollRestorationSSR
    : useScrollRestorationClient

function useScrollRestorationSSR(): UseScrollRestorationReturns {
  return { scroll: noop }
}

function useScrollRestorationClient<
  Name extends keyof RouteMap = keyof RouteMap,
>(options?: UseScrollRestorationOptions<Name>): UseScrollRestorationReturns {
  if (__DEV__ && !inject(SCROLL_RESTORATION_REGISTRATIONS, null)) {
    throw diagnostics.VUE_ROUTER_R0044()
  }
  const [registrations, restore, isActive, parent] = inject(
    SCROLL_RESTORATION_REGISTRATIONS
  )!
  const optionsWithDefaults = {
    ...inject(SCROLL_RESTORATION_OPTIONS_KEY)!,
    ...options,
  }
  const owner: ScrollRestorationOwner = [false, getCurrentScope()!, parent]
  onMounted(() => (owner[0] = true))
  provide(SCROLL_RESTORATION_REGISTRATIONS, [
    registrations,
    restore,
    isActive,
    owner,
  ])

  const add = () => registrations.set(optionsWithDefaults, owner)
  const remove = () => registrations.delete(optionsWithDefaults)

  // in setup() so a pending async page owns its key
  add()
  // a component cached by KeepAlive must not capture another page
  onActivated(add)
  onDeactivated(remove)
  onScopeDispose(remove)

  onRouteRendered(to => {
    if (
      !toValue(optionsWithDefaults.manual) &&
      isActive(optionsWithDefaults, to)
    ) {
      restore(optionsWithDefaults, to)
    }
  })

  return {
    scroll: () => restore(optionsWithDefaults),
  }
}
