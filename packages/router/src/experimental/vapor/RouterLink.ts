import {
  createSlot,
  defineVaporComponent,
  inject,
  reactive,
  renderEffect,
  setDynamicProps,
  setInsertionState,
  template,
  type Block,
  type PropType,
} from 'vue'
import { routerKey } from '../../injectionSymbols'
import type { RouteLocationRaw } from '../../typed-routes'
import {
  type RouterLinkPropsTyped,
  type RouterLinkSlotScope,
} from '../../RouterLink'
import {
  useLink,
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
  // attrs are merged with the props of the `a`
  inheritAttrs: false,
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
    const link = reactive(useLink(props as UseLinkOptions))
    // classic or experimental router
    const { options } = inject(routerKey) as unknown as {
      options: Partial<RouterOptions & EXPERIMENTAL_RouterOptions>
    }
    const currentRoute = inject(routerViewLocationKey)!
    // classic router: its class options are the fallback
    const routerLinkClass =
      options.linkClass ||
      createLinkClass(options.linkActiveClass, options.linkExactActiveClass)

    const a = t0() as HTMLAnchorElement
    renderEffect(() =>
      setDynamicProps(a, [
        {
          'aria-current': link.isExactActive ? props.ariaCurrentValue : null,
          href: link.href,
          // a user `onClick` is merged: both are called
          onClick: link.navigate,
          class: (props.linkClass || routerLinkClass)(
            (+link.isActive + +link.isExactActive) as LinkActiveState,
            // TODO: remove casts with WithExperimentalMatched
            link.route as never,
            currentRoute.value as never
          ),
        },
        attrs,
      ])
    )
    setInsertionState(a)
    createSlot('default', { $: [() => link] })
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
