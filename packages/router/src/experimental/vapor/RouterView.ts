import {
  computed,
  createComponent,
  createDynamicComponent,
  createTemplateRefSetter,
  defineVaporComponent,
  isVaporComponent,
  nextTick,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  watch,
  type Block,
  type VaporComponent,
} from 'vue'
import type { RouteLocationNormalizedLoaded } from '../../typed-routes'
import {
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
      useRouterViewState(props)
    if (__FEATURE_OPTIONS_API__) {
      // option guards are only called on VDOM components
      watch(
        () => [viewRef.value, matchedRouteRef.value, props.name] as const,
        ([instance, record, name]) => {
          // only VDOM instances have `$`, Vapor refs are the exposed values
          if (
            record &&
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
    interface ViewState {
      mounted: boolean
      deactivated: boolean
      interop: boolean
    }
    // current active view state checked by settleView
    let view: ViewState | undefined
    let lastComponent: VaporComponent | undefined

    const settleView = () => {
      const route = routeToDisplay.value
      nextTick(() => {
        // mounted views: Transition out-in mounts them later
        if (view && (view.interop || (view.mounted && !view.deactivated))) {
          settle(route)
        }
      })
    }
    // reused and activated views
    watch(routeToDisplay, settleView, { flush: 'post' })

    // Return a memoized wrapper component rather than an eager createComponent()
    // block so dynamic directives like <KeepAlive><component :is="Component" :key="..." /></KeepAlive>
    // can run withCurrentCacheKey(key) before instantiating the branch.
    const wrappers = new WeakMap<object, VaporComponent>()

    const getViewWrapper = (Component: VaporComponent): VaporComponent => {
      let Wrapper = wrappers.get(Component)
      if (Wrapper) return Wrapper

      Wrapper = defineVaporComponent({
        name:
          (Component as { name?: string; __name?: string }).name ||
          (Component as { name?: string; __name?: string }).__name,
        inheritAttrs: false,
        setup(_wrapperProps, { attrs: slotAttrs, expose }) {
          const instance = createComponent(Component, {
            $: [
              () => {
                const route = routeToDisplay.value
                const routePropsOption =
                  matchedRouteRef.value!.props[props.name]
                return assign(
                  {},
                  routePropsOption
                    ? routePropsOption === true
                      ? route.params
                      : typeof routePropsOption === 'function'
                        ? routePropsOption(route)
                        : routePropsOption
                    : null,
                  attrs,
                  slotAttrs
                )
              },
            ],
          })
          setRef(instance, viewRef)
          const interop = !isVaporComponent(instance)
          const state: ViewState = {
            mounted: interop,
            deactivated: false,
            interop,
          }
          view = state
          if (!interop) {
            if (instance.exposed) expose(instance.exposed)
            onMounted(() => {
              state.mounted = true
              state.deactivated = false
              view = state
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
            })
            onActivated(() => {
              state.deactivated = false
              view = state
              settleView()
            })
            onDeactivated(() => {
              state.deactivated = true
              if (view === state) {
                view = undefined
              }
            })
          } else {
            // VDOM component through vaporInteropPlugin
            settleView()
          }
          onUnmounted(() => {
            state.mounted = false
            if (view === state) {
              view = undefined
            }
          })
          return instance
        },
      })
      wrappers.set(Component, Wrapper)
      return Wrapper
    }

    const slotProps = {
      get Component() {
        const Component = ViewComponent.value as VaporComponent | undefined
        if (!Component) {
          lastComponent = undefined
          return (view = undefined)
        }
        if (lastComponent !== Component) {
          lastComponent = Component
          view = undefined
        }
        return getViewWrapper(Component) as unknown as Block
      },
      get route() {
        return routeToDisplay.value
      },
    }

    return slots.default
      ? slots.default(slotProps)
      : createDynamicComponent(() => slotProps.Component)
  },
})

/**
 * Vapor version of `RouterView`. Displays the component of the current route.
 */
export const RouterView = RouterViewImpl as unknown as {
  new (): {
    $props: RouterViewProps
    $slots: {
      default?: (scope: {
        /**
         * Route component, rendered with `<component :is="Component" />`.
         * `undefined` if no component matches.
         */
        Component: Block | undefined
        route: RouteLocationNormalizedLoaded
      }) => Block
    }
  }
}
