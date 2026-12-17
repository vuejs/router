import { describe, expectTypeOf, it } from 'vitest'
import type { EXPERIMENTAL_Router } from './router'
import type { MatcherPatternPath } from './route-resolver/matchers/matcher-pattern'

// without registering the router on `TypesConfig`
describe('experimental route locations', () => {
  const router = {} as EXPERIMENTAL_Router
  // a group record has no path
  type MatchedPath = MatcherPatternPath | undefined

  it('contains experimental records in matched', () => {
    expectTypeOf(
      router.currentRoute.value.matched[0]!.path
    ).toEqualTypeOf<MatchedPath>()
    expectTypeOf(
      router.resolve('/').matched[0]!.path
    ).toEqualTypeOf<MatchedPath>()
    router.beforeEach((to, from) => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
      expectTypeOf(from.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    router.afterEach(to => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
  })
})
