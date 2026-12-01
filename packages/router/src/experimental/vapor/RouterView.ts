import {
  createComponent,
  createDynamicComponent,
  createTemplateRefSetter,
  defineVaporComponent,
  nextTick,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  watch,
  type Block,
  type VaporComponent,
  type VaporComponentInstance,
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

    const setRef = createTemplateRefSetter()
    // mounted or activated view. Unset while a Transition out-in leaves: the
    // new view (e.g. keyed) is mounted or activated later
    let active: Block | undefined

    const settleView = () => {
      const route = routeToDisplay.value
      nextTick(() => {
        if (active) settle(route)
      })
    }
    // reused views
    watch(routeToDisplay, settleView, { flush: 'post' })

    // one wrapper per route component: `<component :is>` creates it, so
    // KeepAlive and `:key` see the creation
    const wrappers = new WeakMap<VaporComponent, VaporComponent>()
    const getViewWrapper = () => {
      const record = matchedRouteRef.value
      const Component =
        record && (record.components![props.name] as VaporComponent)
      if (!Component) return
      let Wrapper = wrappers.get(Component)
      if (!Wrapper) {
        wrappers.set(
          Component,
          (Wrapper = defineVaporComponent({
            name: Component.name || (Component as any).__name,
            setup(_props, { expose }) {
              let viewProps: Record<string, unknown> | undefined
              const instance = createComponent(
                Component,
                {
                  $: [
                    () => {
                      const route = routeToDisplay.value
                      const record = matchedRouteRef.value
                      // a view cached by KeepAlive still runs its watchers:
                      // it keeps its props until it is displayed again
                      if (
                        !record ||
                        record.components![props.name] !== Component
                      )
                        return viewProps
                      const routePropsOption = record.props[props.name]
                      return (viewProps = assign(
                        {},
                        routePropsOption
                          ? routePropsOption === true
                            ? route.params
                            : typeof routePropsOption === 'function'
                              ? routePropsOption(route)
                              : routePropsOption
                          : null,
                        attrs
                      ))
                    },
                  ],
                },
                undefined,
                // attrs of `<component>` fall through to the view
                true
              )
              if ((__DEV__ || __FEATURE_PROD_DEVTOOLS__) && isBrowser) {
                // the wrapper is reused by other records of the same component
                const record = matchedRouteRef.value!
                // @ts-expect-error: internal
                instance.__vrv_devtools = {
                  depth: depth!.value,
                  name: record.name,
                  path: record.path,
                  meta: record.meta,
                } satisfies RouterViewDevtoolsContext
              }
              const activate = () => {
                active = instance
                // KeepAlive restores a view created before others
                setRef(instance, viewRef)
                settleView()
              }
              const deactivate = () => {
                // Transition in-out mounts the new view first
                if (active === instance) active = undefined
              }
              onMounted(activate)
              onActivated(activate)
              onDeactivated(deactivate)
              onUnmounted(deactivate)
              // template refs on `<component>` get the view
              if ((instance as VaporComponentInstance).exposed) {
                expose((instance as VaporComponentInstance).exposed!)
              }
              return instance
            },
          }))
        )
      }
      return Wrapper
    }

    const slotProps = {
      get Component() {
        return getViewWrapper()
      },
      get route() {
        return routeToDisplay.value
      },
    }

    return slots.default
      ? slots.default(slotProps)
      : createDynamicComponent(getViewWrapper)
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
