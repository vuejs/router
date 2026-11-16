import {
  computed,
  defineComponent,
  getCurrentInstance,
  h,
  inject,
  type VNode,
  type HTMLAttributes,
  toValue,
  watchEffect,
  type MaybeRefOrGetter,
  type PropType,
} from 'vue'
import { routerKey, routerViewLocationKey } from '../injectionSymbols'
import { diagnostics } from '../diagnostics'
import { isRouteLocation } from '../types'
import { isBrowser, noop } from '../utils'
import {
  shouldHandleLinkClick,
  getLinkActiveState,
  preferSingleVNode,
  type LinkActiveState,
  type RouterLinkOptions,
  type RouterLinkProps as ClassicRouterLinkProps,
  type RouterLinkPropsTyped,
  type RouterLinkSlotScope,
  type UseLinkDevtoolsContext,
  type UseLinkReturn,
} from '../RouterLink'
import type { NavigationFailure } from '../errors'
import type {
  RouteLocationNormalizedLoaded,
  RouteLocationRaw,
  RouteLocationResolved,
} from '../typed-routes'
import type {
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouteRecordNormalized,
} from './router'

export type { RouterLinkI as _RouterLinkI, RouterLinkSlotScope, UseLinkReturn }

/**
 * Props of the experimental {@link RouterLink}.
 */
export interface RouterLinkProps extends RouterLinkOptions {
  /**
   * Whether RouterLink should not wrap its content in an `a` tag. Useful when
   * using `v-slot` to create a custom RouterLink
   */
  custom?: boolean
  /**
   * Computes the class of this link. Replaces the `linkClass` option of the
   * router.
   */
  linkClass?: LinkClass
  /**
   * Value passed to the attribute `aria-current` when the link is exact active.
   *
   * @defaultValue `'page'`
   */
  ariaCurrentValue?: ClassicRouterLinkProps['ariaCurrentValue']
  /**
   * Pass the returned promise of `router.push()` to
   * `document.startViewTransition()` if supported.
   */
  viewTransition?: boolean
}

type LinkActiveLocation = Parameters<typeof getLinkActiveState>[0]

/**
 * Options passed to {@link useLink}.
 */
export interface UseLinkOptions {
  to: MaybeRefOrGetter<RouteLocationRaw>
  replace?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Pass the returned promise of `router.push()` to
   * `document.startViewTransition()` if supported.
   */
  viewTransition?: MaybeRefOrGetter<boolean | undefined>
}

type Record_ = EXPERIMENTAL_RouteRecordNormalized

// TODO: clean up and simplify when the experimental types are adopted everywhere
// distributive: keeps each typed route variant for name-based narrowing
type WithExperimentalMatched<T> = T extends unknown
  ? Omit<T, 'matched'> & { matched: Record_[] }
  : never

/**
 * Returns the class of a {@link RouterLink}. `state` is the active state of
 * the link: `target` is its resolved location and `current` is the route of
 * the closest `RouterView`.
 */
export type LinkClass = (
  state: LinkActiveState,
  target: WithExperimentalMatched<RouteLocationResolved>,
  current: WithExperimentalMatched<RouteLocationNormalizedLoaded>
) => HTMLAttributes['class']

/**
 * Creates a {@link LinkClass} that adds `active` to active links and `exact`
 * to exact active links.
 *
 * @internal
 */
export const createLinkClass =
  (
    active = 'router-link-active',
    exact = 'router-link-exact-active'
  ): LinkClass =>
  state => ({ [active]: state > 0, [exact]: state > 1 })

const defaultLinkClass = /*#__PURE__*/ createLinkClass()

/**
 * Returns the behavior of a {@link RouterLink} without the rendering part.
 * Active states compare against the route of the closest `RouterView`.
 */
export function useLink(options: UseLinkOptions): UseLinkReturn {
  const router = inject(routerKey) as unknown as EXPERIMENTAL_Router
  const currentRoute = inject(routerViewLocationKey)!

  const route = computed(() => {
    const to = toValue(options.to)
    if (__DEV__ && !isRouteLocation(to)) {
      diagnostics.VUE_ROUTER_R0050({ to })
    }
    return router.resolve(to)
  })

  const state = computed(() =>
    getLinkActiveState(
      // records only need `aliasOf` and a comparable `path`
      route.value as unknown as LinkActiveLocation,
      currentRoute.value as unknown as LinkActiveLocation
    )
  )

  const isActive = computed(() => state.value > 0)
  const isExactActive = computed(() => state.value > 1)

  function navigate(
    e: Partial<MouseEvent> = {}
  ): Promise<void | NavigationFailure> {
    if (shouldHandleLinkClick(e)) {
      // navigate() can be called without an event
      e.preventDefault?.()
      const p = router[toValue(options.replace) ? 'replace' : 'push'](
        toValue(options.to)
      ).catch(noop)
      if (
        toValue(options.viewTransition) &&
        typeof document !== 'undefined' &&
        'startViewTransition' in document
      ) {
        document.startViewTransition(() => p)
      }
      return p
    }
    return Promise.resolve()
  }

  if ((__DEV__ || __FEATURE_PROD_DEVTOOLS__) && isBrowser) {
    const instance = getCurrentInstance()
    if (instance) {
      const ctx = {} as UseLinkDevtoolsContext
      // @ts-expect-error: internal
      ;(instance.__vrl_devtools ||= []).push(ctx)
      watchEffect(
        () => {
          ctx.route = route.value
          ctx.isActive = isActive.value
          ctx.isExactActive = isExactActive.value
          ctx.error = isRouteLocation(toValue(options.to))
            ? null
            : 'Invalid "to" value'
        },
        { flush: 'post' }
      )
    }
  }

  return {
    route,
    href: computed(() => route.value.href),
    isActive,
    isExactActive,
    navigate,
  }
}

export const RouterLinkImpl = /*#__PURE__*/ defineComponent({
  name: 'RouterLink',
  props: {
    to: {
      type: [String, Object] as PropType<RouteLocationRaw>,
      required: true,
    },
    replace: Boolean,
    custom: Boolean,
    linkClass: Function as PropType<LinkClass>,
    ariaCurrentValue: {
      type: String as PropType<RouterLinkProps['ariaCurrentValue']>,
      default: 'page',
    },
    viewTransition: Boolean,
  },

  useLink,

  setup(props, { slots }) {
    if (__DEV__ && props.custom) {
      diagnostics.VUE_ROUTER_D0003()
    }
    // props are reactive: toValue() reads them lazily
    const { route, isActive, isExactActive, navigate } = useLink(
      props as UseLinkOptions
    )
    const { options } = inject(routerKey) as unknown as EXPERIMENTAL_Router
    const currentRoute = inject(routerViewLocationKey)!

    return () => {
      const r = route.value
      const active = isActive.value
      const exact = isExactActive.value
      const children =
        slots.default &&
        preferSingleVNode(
          slots.default({
            route: r,
            href: r.href,
            isActive: active,
            isExactActive: exact,
            navigate,
          })
        )
      return props.custom
        ? children
        : h(
            'a',
            {
              'aria-current': exact ? props.ariaCurrentValue : null,
              href: r.href,
              onClick: navigate,
              class: (props.linkClass || options.linkClass || defaultLinkClass)(
                (+active + +exact) as LinkActiveState,
                // TODO: remove casts with WithExperimentalMatched
                r as never,
                currentRoute.value as never
              ),
            },
            children
          )
    }
  },
})

/**
 * Component to render a link that triggers a navigation on click. Made for
 * `experimental_createRouter()`.
 */
export const RouterLink: RouterLinkI = RouterLinkImpl as any

/**
 * Typed version of the experimental `RouterLink` component.
 *
 * @internal
 */
interface RouterLinkI {
  new <Custom extends boolean | undefined = boolean | undefined>(): {
    $props: RouterLinkPropsTyped<Custom, RouterLinkProps>
    $slots: {
      default?: (scope: RouterLinkSlotScope) => VNode[]
    }
  }

  /**
   * Access to `useLink()` without depending on using vue-router
   *
   * @internal
   */
  useLink: typeof useLink
}
