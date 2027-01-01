import {
  createSlot,
  defineVaporComponent,
  inject,
  renderEffect,
  setAttr,
  setClass,
  setInsertionState,
  setListener,
  template,
  type Block,
  type PropType,
} from 'vue'
import { routerKey } from '../../injectionSymbols'
import type { RouteLocationRaw } from '../../typed-routes'
import { type RouterLinkPropsTyped } from '../../RouterLink'
import {
  useLink,
  type RouterLinkSlotScope,
  createLinkClass,
  type LinkActiveState,
  type LinkClass,
  type RouterLinkProps,
  type UseLinkOptions,
} from '../RouterLink'
import { routerViewLocationKey } from '../../injectionSymbols'
import type { EXPERIMENTAL_RouterOptions } from '../router'
import type { RouterOptions } from '../../router'
import { diagnostics } from '../../diagnostics'

const t0 = /*#__PURE__*/ template('<a>', 1)

export const RouterLinkImpl = /*#__PURE__*/ defineVaporComponent({
  name: 'RouterLink',
  props: {
    to: {
      type: [String, Object] as PropType<RouteLocationRaw>,
      required: true,
    },
    replace: Boolean,
    linkClass: Function as PropType<LinkClass>,
    ariaCurrentValue: {
      type: String as PropType<RouterLinkProps['ariaCurrentValue']>,
      default: 'page',
    },
    viewTransition: Boolean,
  },

  useLink,

  setup(props, { attrs }) {
    if (__DEV__ && 'custom' in attrs) {
      diagnostics.VUE_ROUTER_R0051()
    }
    // props are reactive: toValue() reads them lazily
    const { route, href, isActive, isExactActive, navigate } = useLink(
      props as UseLinkOptions
    )
    // classic or experimental router
    const { options } = inject(routerKey) as unknown as {
      options: Partial<RouterOptions & EXPERIMENTAL_RouterOptions>
    }
    const currentRoute = inject(routerViewLocationKey)!
    // classic router: its class options are the fallback
    const defaultLinkClass = createLinkClass(
      options.linkActiveClass,
      options.linkExactActiveClass
    )

    const a = t0() as HTMLAnchorElement
    // a user `@click` falls through onto the same invoker layer, running after navigate
    setListener(a, 'onClick', navigate)
    renderEffect(() => {
      const state = (+isActive.value + +isExactActive.value) as LinkActiveState
      const linkClass = props.linkClass || options.linkClass
      setAttr(
        a,
        'aria-current',
        isExactActive.value ? props.ariaCurrentValue : null
      )
      setAttr(a, 'href', href.value)
      setClass(
        a,
        linkClass
          ? linkClass(
              state,
              // TODO: remove casts with WithExperimentalMatched
              route.value as never,
              currentRoute.value as never
            )
          : defaultLinkClass(state, null!, null!)
      )
    })
    setInsertionState(a)
    createSlot('default', {
      get route() {
        return route.value
      },
      get href() {
        return href.value
      },
      get isActive() {
        return isActive.value
      },
      get isExactActive() {
        return isExactActive.value
      },
      navigate,
    })
    return a
  },
})

/**
 * Vapor version of the experimental `RouterLink`. Renders a link that
 * triggers a navigation on click.
 */
export const RouterLink: RouterLinkI = RouterLinkImpl as any

/**
 * Typed version of the Vapor `RouterLink` component.
 *
 * @internal
 */
interface RouterLinkI {
  new (): {
    $props: Omit<RouterLinkPropsTyped<false, RouterLinkProps>, 'custom'>
    $slots: {
      default?: (scope: RouterLinkSlotScope) => Block
    }
  }

  /**
   * Access to `useLink()` without depending on using vue-router
   *
   * @internal
   */
  useLink: typeof useLink
}
