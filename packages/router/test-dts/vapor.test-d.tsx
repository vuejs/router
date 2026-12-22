import 'vue/jsx'
import { RouterLink, RouterView } from 'vue-router/experimental/vapor'
import { describe, expectTypeOf, it } from 'vitest'

describe('Vapor components', () => {
  it('allows component attrs on RouterView', () => {
    expectTypeOf<JSX.Element>(<RouterView class="main-outlet" />)
    expectTypeOf<JSX.Element>(<RouterView style="color: red" />)
    expectTypeOf<JSX.Element>(<RouterView name="aside" />)
    // @ts-expect-error: invalid prop
    expectTypeOf<JSX.Element>(<RouterView nope="x" />)

    // JSX adds `key` and `ref` on its own, `strictTemplates` reads `$props`
    type ViewProps = InstanceType<typeof RouterView>['$props']
    expectTypeOf<ViewProps>().toHaveProperty('class')
    expectTypeOf<ViewProps>().toHaveProperty('style')
    expectTypeOf<ViewProps>().toHaveProperty('key')
  })

  it('allows component attrs on RouterLink', () => {
    expectTypeOf<JSX.Element>(<RouterLink to="/" class="link" />)

    type LinkProps = InstanceType<typeof RouterLink>['$props']
    expectTypeOf<LinkProps>().toHaveProperty('class')
    expectTypeOf<LinkProps>().toHaveProperty('key')
  })
})
