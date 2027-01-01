import {
  computed,
  createComponent,
  createDynamicBlock,
  createDynamicComponent,
  createSlot,
  createTemplateRefSetter,
  defineVaporComponent,
  isVaporComponent,
  mergeProps,
  nextTick,
  onActivated,
  onMounted,
  onScopeDispose,
  onUnmounted,
  watch,
  type AllowedComponentProps,
  type Block,
  type ComponentCustomProps,
  type VaporComponent,
  type VaporComponentInstance,
  type VaporDynamicBlock,
  type VaporFragment,
  type VNodeProps,
} from 'vue'
import type { RouteLocationNormalizedLoaded } from '../../typed-routes'
import {
  callEnterCallbacks,
  routerViewProps,
  useRouterViewState,
  type RouterViewDevtoolsContext,
  type RouterViewProps,
} from '../../RouterView'
import { assign, isBrowser } from '../../utils'

export type { RouterViewProps }

export const RouterViewImpl = /*#__PURE__*/ defineVaporComponent({
  name: 'RouterView',
  // #674 we manually inherit them
  inheritAttrs: false,
  props: routerViewProps,

  setup(props, { attrs, slots }) {
    const [routeToDisplay, matchedRouteRef, viewRef, settle, depth] =
      useRouterViewState(
        props,
        // TODO: remove in v6, only for the classic router
        __FEATURE_OPTIONS_API__ ? callEnterCallbacks : undefined
      )
    // TODO: remove in v6, only for the classic router
    if (__FEATURE_OPTIONS_API__) {
      // option guards are only called on VDOM components
      watch(
        () => [viewRef.value, matchedRouteRef.value, props.name] as const,
        ([instance, record, name]) => {
          // only VDOM public instances have `$`
          if (
            record &&
            // records of the experimental router have no instances
            record.instances &&
            instance &&
            instance.$ &&
            record.instances[name] !== instance
          ) {
            record.instances[name] = instance
            // remove the instance reference to prevent leak
            onUnmounted(() => {
              if (record.instances[name] === instance) {
                record.instances[name] = null
              }
            }, instance.$)
          }
        },
        { flush: 'post' }
      )
    }
    const ViewComponent = computed(() => {
      const matchedRoute = matchedRouteRef.value
      return matchedRoute && matchedRoute.components![props.name]
    })
    const setRef = createTemplateRefSetter()
    // currently active view and its component type, undefined if nothing is displayed
    let activeView: VaporComponentInstance | VaporFragment | undefined
    let activeViewType: VaporComponent | undefined
    // views that have their hooks, as KeepAlive returns the ones it cached
    const tracked = new WeakSet<VaporComponentInstance>()

    const settleView = () => {
      const route = routeToDisplay.value
      nextTick(() => {
        // mounted views matching the current route component: Transition out-in
        // mounts the incoming view later, after the outgoing one leaves
        if (
          activeView &&
          activeViewType === ViewComponent.value &&
          (!isVaporComponent(activeView) ||
            (activeView.isMounted && !activeView.isDeactivated))
        ) {
          settle(route)
        }
      })
    }
    // reused views (same component across param/query/record changes)
    watch(routeToDisplay, settleView, { flush: 'post' })

    const resolveRouteProps = () => {
      const matched = matchedRouteRef.value
      const routePropsOption = matched && matched.props[props.name]
      return assign(
        {},
        routePropsOption
          ? routePropsOption === true
            ? routeToDisplay.value.params
            : typeof routePropsOption === 'function'
              ? routePropsOption(routeToDisplay.value)
              : routePropsOption
          : null,
        attrs
      )
    }

    // Lazy block factory so `<component :is="Component" />` instantiates the
    // route component inside its own branch scope, KeepAlive key context,
    // Transition out-in timing, and SSR hydration branch.
    const boundComponent = computed<VaporDynamicBlock | undefined>(() => {
      const Comp = ViewComponent.value as VaporComponent | undefined
      if (!Comp) return undefined
      return createDynamicBlock((rawProps, rawSlots, flags, once) => {
        const created = createComponent(
          Comp,
          rawProps
            ? () =>
                mergeProps(
                  resolveRouteProps(),
                  typeof rawProps === 'function' ? rawProps() : rawProps
                )
            : resolveRouteProps,
          rawSlots,
          // DYNAMIC_PROPS: each route has its own set of props.
          flags | 8,
          once
        )
        activeView = created
        activeViewType = Comp
        onScopeDispose(() => {
          if (activeView === created) {
            activeView = undefined
            viewRef.value = null
          }
        }, true)
        // VDOM component through vaporInteropPlugin
        if (!isVaporComponent(created)) {
          setRef(created, viewRef)
          settleView()
        } else if (!tracked.has(created)) {
          tracked.add(created)
          const instance = created
          const onViewMounted = () => {
            viewRef.value = instance as any
            if ((__DEV__ || __FEATURE_PROD_DEVTOOLS__) && isBrowser) {
              const record = matchedRouteRef.value
              // @ts-expect-error: internal
              instance.__vrv_devtools = {
                depth: depth!.value,
                name: record!.name,
                path: record!.path,
                meta: record!.meta,
              } satisfies RouterViewDevtoolsContext
            }
            settleView()
          }
          // a hydrated view is already mounted: its hook would not run.
          // Later, as this callback must not track what the hook reads.
          if (instance.isMounted) nextTick(onViewMounted)
          else onMounted(onViewMounted, instance)
          // a new function: the hook is wrapped once per function
          onActivated(() => {
            activeView = instance
            activeViewType = Comp
            viewRef.value = instance as any
            settleView()
          }, instance)
        }
        return created
      })
    })

    const slotProps = {
      get Component() {
        return boundComponent.value
      },
      get route() {
        return routeToDisplay.value
      },
    }

    // a slot outlet, as the server renders the slot
    return slots.default
      ? createSlot('default', slotProps)
      : createDynamicComponent(
          () => boundComponent.value,
          null,
          null,
          // SINGLE_ROOT: the only root of this RouterView. With SSR, it
          // hydrates the nodes the server rendered for the view.
          1
        )
  },
})

/**
 * Vapor version of `RouterView`. Displays the component of the current route.
 */
export const RouterView = RouterViewImpl as unknown as {
  new (): {
    $props: AllowedComponentProps &
      ComponentCustomProps &
      VNodeProps &
      RouterViewProps
    $slots: {
      default?: (scope: {
        /**
         * Route component, rendered with `<component :is="Component" />`.
         * `undefined` if no component matches.
         */
        Component: VaporDynamicBlock | undefined
        route: RouteLocationNormalizedLoaded
      }) => Block
    }
  }
}
