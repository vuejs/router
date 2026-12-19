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
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type PropType,
  type Ref,
  type UnwrapRef,
} from 'vue'
import { routerKey, routerViewLocationKey } from '../injectionSymbols'
import { isSameRouteLocationParams } from '../location'
import { diagnostics } from '../diagnostics'
import { isRouteLocation } from '../types'
import { isBrowser, noop } from '../utils'
import {
  shouldHandleLinkClick,
  includesParams,
  preferSingleVNode,
  type RouterLinkOptions,
  type RouterLinkProps as ClassicRouterLinkProps,
  type RouterLinkPropsTyped,
  type UseLinkDevtoolsContext,
} from '../RouterLink'
import type { NavigationFailure } from '../errors'
import type {
  RouteLocationRaw,
  RouteLocationResolved,
  RouteMap,
} from '../typed-routes'
import type {
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouteRecordNormalized,
} from './router'
import type {
  EXPERIMENTAL_RouteLocationNormalized,
  EXPERIMENTAL_RouteLocationResolved,
} from './route-location'

export type { RouterLinkI as _RouterLinkI }

// TODO(v6): the injection key is typed with the classic locations
const experimental_routerViewLocationKey =
  routerViewLocationKey as unknown as InjectionKey<
    Ref<EXPERIMENTAL_RouteLocationNormalized>
  >

/**
 * Return type of {@link useLink}.
 */
export interface UseLinkReturn<Name extends keyof RouteMap = keyof RouteMap> {
  route: ComputedRef<EXPERIMENTAL_RouteLocationResolved<Name>>
  href: ComputedRef<string>
  isActive: ComputedRef<boolean>
  isExactActive: ComputedRef<boolean>
  navigate(e?: MouseEvent): Promise<void | NavigationFailure>
}

/**
 * Scope passed to the default slot of {@link RouterLink}. Same as the return
 * of {@link useLink} with refs unwrapped. `route` is the classic location
 * unless `TypesConfig['Router']` is an experimental router.
 */
export type RouterLinkSlotScope<Name extends keyof RouteMap = keyof RouteMap> =
  Omit<UnwrapRef<UseLinkReturn<Name>>, 'route'> & {
    route: RouteLocationResolved<Name>
  }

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

const orig = (r: Record_ | undefined) => r && (r.aliasOf || r)

const indexOfRecord = (matched: Record_[], record: Record_) =>
  matched.findIndex(r => orig(r) === orig(record))

/**
 * Active state of a link: `0` is inactive, `1` is active, `2` is exact active.
 */
export type LinkActiveState = 0 | 1 | 2

/**
 * The link is active if its last route record is in the current matched
 * records and the current params include its params. It is exact active if
 * that record is the last one and the params are the same. A link to an index
 * child is active through its parent, even across groups without a path.
 *
 * @internal Exposed for integrations (e.g. Nuxt). Not covered by semver.
 */
export const getLinkActiveState = (
  target: EXPERIMENTAL_RouteLocationNormalized,
  current: EXPERIMENTAL_RouteLocationNormalized
): LinkActiveState => {
  const { matched } = target
  const currentMatched = current.matched
  const record = matched.at(-1)
  if (!record) return 0
  let i = indexOfRecord(currentMatched, record)
  let parent = record.parent
  // skip groups: they have no path
  while (parent && !parent.path) parent = parent.parent
  // an index child shares the path matcher of its parent: on a sibling of
  // the index child, the link is active through the parent
  if (
    i < 0 &&
    parent &&
    orig(record)!.path === orig(parent)!.path &&
    orig(currentMatched.at(-1))?.path !== orig(parent)!.path
  ) {
    i = indexOfRecord(currentMatched, parent)
  }
  // includesParams and isSameRouteLocationParams compare differently (e.g.
  // `'1'` vs `['1']`) but the resolver parses params from the built URL, so
  // both sides always have the same shape
  return i < 0 || !includesParams(current.params, target.params)
    ? 0
    : i === currentMatched.length - 1 &&
        isSameRouteLocationParams(current.params, target.params)
      ? 2
      : 1
}

/**
 * Returns the class of a {@link RouterLink}. `state` is the active state of
 * the link: `target` is its resolved location and `current` is the route of
 * the closest `RouterView`.
 */
export type LinkClass = (
  state: LinkActiveState,
  target: EXPERIMENTAL_RouteLocationResolved,
  current: EXPERIMENTAL_RouteLocationNormalized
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
  const currentRoute = inject(experimental_routerViewLocationKey)!

  const route = computed(() => {
    const to = toValue(options.to)
    if (__DEV__ && !isRouteLocation(to)) {
      diagnostics.VUE_ROUTER_R0050({ to })
    }
    return router.resolve(to)
  })

  const state = computed(() =>
    getLinkActiveState(route.value, currentRoute.value)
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
          ctx.route = route.value as unknown as UseLinkDevtoolsContext['route']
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
    const currentRoute = inject(experimental_routerViewLocationKey)!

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
                r,
                currentRoute.value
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
