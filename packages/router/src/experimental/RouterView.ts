import {
  defineComponent,
  getCurrentInstance,
  h,
  nextTick,
  type VNode,
} from 'vue'
import {
  normalizeSlot,
  routerViewProps,
  useRouterViewState,
  warnDeprecatedUsage,
  type RouterView as RouterViewType,
  type RouterViewDevtoolsContext,
} from '../RouterView'
import { assign, isArray, isBrowser } from '../utils'

export type { RouterViewProps } from '../RouterView'

/**
 * Fork of the classic `RouterView` without the Options API. Only supports the
 * experimental router.
 */
// TODO: in v6, replace the classic RouterView with this one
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
      useRouterViewState(props)
    const { app } = getCurrentInstance()!.appContext

    return () => {
      const route = routeToDisplay.value
      const matchedRoute = matchedRouteRef.value
      const ViewComponent = matchedRoute && matchedRoute.components![props.name]

      if (!ViewComponent) {
        return normalizeSlot(slots.default, { Component: ViewComponent, route })
      }

      // runs after the view's own mounted/updated/activated hooks, after
      // Suspense resolves, and after an out-in Transition enters
      const onVnodeSettled = (vnode: VNode) => {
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

      const routePropsOption = matchedRoute.props[props.name]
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
 * Component to display the current route. It does not call option guards
 * like `beforeRouteEnter()`: use the plugin of `vue-router/options-api`.
 */
export const RouterView = RouterViewImpl as unknown as typeof RouterViewType
