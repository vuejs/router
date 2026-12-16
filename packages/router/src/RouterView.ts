import type {
  PropType,
  ComponentPublicInstance,
  VNodeProps,
  AllowedComponentProps,
  ComponentCustomProps,
  Slot,
  VNode,
  Component,
} from 'vue'
import {
  h,
  inject,
  provide,
  defineComponent,
  unref,
  getCurrentInstance,
  computed,
  watch,
  nextTick,
  shallowRef,
} from 'vue'
import type {
  RouteLocationNormalized,
  RouteLocationNormalizedLoaded,
} from './typed-routes'
import type { RouteLocationMatched } from './types'
import {
  matchedRouteKey,
  viewDepthKey,
  routerViewLocationKey,
  routeLocationKey,
  routerViewOnRouteRenderedKey,
} from './injectionSymbols'
import type { OnRouteRenderedCallback } from './experimental/on-route-rendered'
import { assign, isArray, isBrowser } from './utils'
import { diagnostics } from './diagnostics'
import {
  createReactiveRoute,
  isSameRouteRecord,
  START_LOCATION_NORMALIZED,
} from './location'

export interface RouterViewProps {
  name?: string
  /**
   * Route to display instead of the current one. Nested views and `useRoute()`
   * in descendants also use it.
   */
  // allow looser type for user facing api
  route?: RouteLocationNormalized
}

export interface RouterViewDevtoolsContext extends Pick<
  RouteLocationMatched,
  'path' | 'name' | 'meta'
> {
  depth: number
}

/**
 * Props of the VDOM and Vapor `RouterView`.
 * @internal
 */
export const routerViewProps = {
  name: {
    type: String as PropType<string>,
    default: 'default',
  },
  route: Object as PropType<RouteLocationNormalizedLoaded>,
}

/**
 * State shared by the VDOM and Vapor `RouterView`.
 * @internal
 */
export function useRouterViewState(
  props: {
    name: string
    route?: RouteLocationNormalizedLoaded
  },
  // TODO: remove in v6, only used by the classic router
  onViewEnter?: typeof callEnterCallbacks
) {
  const injectedRoute = inject(routerViewLocationKey)!
  const routeToDisplay = computed<RouteLocationNormalizedLoaded>(
    () => props.route || injectedRoute.value
  )
  const injectedDepth = inject(viewDepthKey, 0)
  // The depth changes based on empty components option, which allows passthrough routes e.g. routes with children
  // that are used to reuse the `path` property
  const depth = computed<number>(() => {
    let initialDepth = unref(injectedDepth)
    const { matched } = routeToDisplay.value
    let matchedRoute: RouteLocationMatched | undefined
    while ((matchedRoute = matched[initialDepth]) && !matchedRoute.components) {
      initialDepth++
    }
    return initialDepth
  })
  const matchedRouteRef = computed<RouteLocationMatched | undefined>(
    () => routeToDisplay.value.matched[depth.value]
  )

  provide(
    viewDepthKey,
    computed(() => depth.value + 1)
  )
  provide(matchedRouteKey, matchedRouteRef)
  provide(routerViewLocationKey, routeToDisplay)
  // #2673 descendants' useRoute() follows the `route` prop
  provide(routeLocationKey, createReactiveRoute(routeToDisplay))

  // onRouteRendered() callbacks of descendants without a closer RouterView
  const onRouteRenderedCallbacks = new Set<OnRouteRenderedCallback>()
  provide(routerViewOnRouteRenderedKey, onRouteRenderedCallbacks)

  const viewRef = shallowRef<ComponentPublicInstance | null>()
  let settledRoute = START_LOCATION_NORMALIZED

  // watch at the same time the component instance, the route record we are
  // rendering, and the name
  watch(
    () => [viewRef.value, matchedRouteRef.value, props.name] as const,
    ([instance, to, name], [oldInstance, from, _oldName]) => {
      // copy reused instances
      if (to) {
        // the component instance is reused for a different route or name, so
        // we copy any saved update or leave guards. With async setup, the
        // mounting component will mount before the matchedRoute changes,
        // making instance === oldInstance, so we check if guards have been
        // added before. This works because we remove guards when
        // unmounting/deactivating components
        if (from && from !== to && instance && instance === oldInstance) {
          if (!to.leaveGuards.size) {
            to.leaveGuards = from.leaveGuards
          }
          if (!to.updateGuards.size) {
            to.updateGuards = from.updateGuards
          }
        }
      }

      if (
        onViewEnter &&
        instance &&
        to &&
        // if there is no instance but to and from are the same this might be
        // the first visit
        (!from || !isSameRouteRecord(to, from) || !oldInstance)
      ) {
        onViewEnter(instance, to, name)
      }
    },
    { flush: 'post' }
  )

  /**
   * Calls the `onRouteRendered()` callbacks if `route` is displayed. Call it
   * in a `nextTick()` after the view is in the document: other views and hooks
   * of the same flush (nested RouterView, onActivated) run before it.
   *
   * @param route - route being displayed, read before the `nextTick()`
   */
  const settle = (route: RouteLocationNormalizedLoaded) => {
    if (
      // not already called: unrelated re-render or failed navigation (the
      // route didn't change)
      settledRoute !== route &&
      // not stale (e.g. the old branch of a pending Suspense). Also skips
      // views memoized with v-memo (e.g. `[route.path]`): they self-update
      // with the props of the memoized render, so navigations that keep the
      // memo key are missed
      routeToDisplay.value === route
    ) {
      const from = settledRoute
      settledRoute = route
      for (const callback of onRouteRenderedCallbacks) {
        callback(route, from)
      }
    }
  }

  // a tuple minifies better than an object. depth is only for devtools
  return (
    __DEV__ || __FEATURE_PROD_DEVTOOLS__
      ? [routeToDisplay, matchedRouteRef, viewRef, settle, depth]
      : [routeToDisplay, matchedRouteRef, viewRef, settle]
  ) as [
    typeof routeToDisplay,
    typeof matchedRouteRef,
    typeof viewRef,
    typeof settle,
    depth?: typeof depth,
  ]
}

/**
 * Calls the callbacks passed to `next()` in `beforeRouteEnter()`.
 *
 * @internal
 */
// TODO: remove in v6, the OptionsApiPlugin calls them
export function callEnterCallbacks(
  instance: ComponentPublicInstance,
  record: RouteLocationMatched,
  name: string
) {
  // records of the experimental router have no enterCallbacks
  ;((record.enterCallbacks && record.enterCallbacks[name]) || []).forEach(
    callback => callback(instance)
  )
}

export const RouterViewImpl = /*#__PURE__*/ defineComponent({
  name: 'RouterView',
  // #674 we manually inherit them
  inheritAttrs: false,
  props: routerViewProps,

  // Better compat for @vue/compat users
  // https://github.com/vuejs/router/issues/1315
  compatConfig: { MODE: 3 },

  setup(props, { attrs, slots }) {
    __DEV__ && warnDeprecatedUsage()

    const [routeToDisplay, matchedRouteRef, viewRef, settle, depth] =
      useRouterViewState(
        props,
        __FEATURE_OPTIONS_API__ ? callEnterCallbacks : undefined
      )
    const { app } = getCurrentInstance()!.appContext

    return () => {
      const route = routeToDisplay.value
      // we need the value at the time we render because when we unmount, we
      // navigated to a different location so the value is different
      const currentName = props.name
      const matchedRoute = matchedRouteRef.value
      const ViewComponent =
        matchedRoute && matchedRoute.components![currentName]

      if (!ViewComponent) {
        return normalizeSlot(slots.default, { Component: ViewComponent, route })
      }

      // runs after the view's own mounted/updated/activated hooks, after
      // Suspense resolves, and after an out-in Transition enters
      const onVnodeSettled = (vnode: VNode) => {
        // read by option guards, also for reused instances of a new route
        // records of the experimental router have no instances
        if (__FEATURE_OPTIONS_API__ && matchedRoute.instances) {
          matchedRoute.instances[currentName] = viewRef.value
        }
        nextTick(() => {
          // a pending async component root has no el yet, only its
          // placeholder comment does
          while (!vnode.el && vnode.component) vnode = vnode.component.subTree
          // not in a Suspense hidden container, e.g. KeepAlive activating
          // inside a pending Suspense, a later hook fires once it is moved.
          // nextTick: the app container isn't set yet during the initial
          // mount
          if (
            (vnode.el as Node | null)?.getRootNode() ===
            (app._container as Node).getRootNode()
          ) {
            settle(route)
          }
        })
      }

      const routePropsOption = matchedRoute.props[currentName]
      const routeProps = routePropsOption
        ? routePropsOption === true
          ? route.params
          : typeof routePropsOption === 'function'
            ? routePropsOption(route)
            : routePropsOption
        : null

      const component = h(
        ViewComponent,
        assign({}, routeProps, attrs, {
          onVnodeUnmounted: __FEATURE_OPTIONS_API__
            ? (vnode: VNode) => {
                // remove the instance reference to prevent leak
                if (vnode.component!.isUnmounted && matchedRoute.instances) {
                  matchedRoute.instances[currentName] = null
                }
              }
            : undefined,
          onVnodeMounted: onVnodeSettled,
          onVnodeUpdated: onVnodeSettled,
          ref: viewRef,
        })
      )

      if (
        (__DEV__ || __FEATURE_PROD_DEVTOOLS__) &&
        isBrowser &&
        component.ref
      ) {
        // TODO: can display if it's an alias, its props
        const info: RouterViewDevtoolsContext = {
          depth: depth!.value,
          name: matchedRoute.name,
          path: matchedRoute.path,
          meta: matchedRoute.meta,
        }

        const internalInstances = isArray(component.ref)
          ? component.ref.map(r => r.i)
          : [component.ref.i]

        internalInstances.forEach(instance => {
          if (instance) {
            // @ts-expect-error
            // to prevent possible race condition in SSR
            // https://github.com/vuejs/router/pull/2789
            instance.__vrv_devtools = info
          }
        })
      }

      return (
        // pass the vnode to the slot as a prop.
        // h and <component :is="..."> both accept vnodes
        normalizeSlot(slots.default, { Component: component, route }) ||
        component
      )
    }
  },
})

/**
 * @internal
 */
export function normalizeSlot(slot: Slot | undefined, data: any) {
  if (!slot) return null
  const slotContent = slot(data)
  return slotContent.length === 1 ? slotContent[0] : slotContent
}

// export the public type for h/tsx inference
// also to avoid inline import() in generated d.ts files
/**
 * Component to display the current route the user is at.
 */
export const RouterView = RouterViewImpl as unknown as {
  new (): {
    $props: AllowedComponentProps &
      ComponentCustomProps &
      VNodeProps &
      RouterViewProps

    $slots: {
      default?: ({
        Component,
        route,
      }: {
        Component: VNode
        route: RouteLocationNormalizedLoaded
      }) => VNode[]
    }
  }
}

// warn against deprecated usage with <transition> & <keep-alive>
// due to functional component being no longer eager in Vue 3
/**
 * @internal
 */
export function warnDeprecatedUsage() {
  const instance = getCurrentInstance()!
  const parentName = instance.parent && instance.parent.type.name
  const parentSubTreeType =
    instance.parent && instance.parent.subTree && instance.parent.subTree.type
  if (
    parentName &&
    (parentName === 'KeepAlive' || parentName.includes('Transition')) &&
    typeof parentSubTreeType === 'object' &&
    (parentSubTreeType as Component).name === 'RouterView'
  ) {
    const comp = parentName === 'KeepAlive' ? 'keep-alive' : 'transition'
    diagnostics.VUE_ROUTER_R0060({ comp })
  }
}
