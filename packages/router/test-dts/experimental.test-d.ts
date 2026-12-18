import { describe, it, expectTypeOf } from 'vitest'
import type {
  EXPERIMENTAL_ResolverDynamic,
  EXPERIMENTAL_RouteLocationNormalizedTyped,
  EXPERIMENTAL_RouteLocationResolvedTyped,
  EXPERIMENTAL_Router,
  EXPERIMENTAL_RouterOptions,
} from 'vue-router/experimental'
import {
  definePage,
  normalizeRouteRecord,
  useScrollRestoration,
  MatcherPatternPathStatic,
  onRouteRendered,
  type LinkClass,
  type RouterLinkSlotScope,
  type MatcherPatternPath,
} from 'vue-router/experimental'
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useLink,
  type UseLinkOptions,
  useRoute,
  useRouter,
} from 'vue-router'
import { defineComponent, ref, type FunctionalComponent } from 'vue'

// Structural records allow parsed params beyond the classic string constraint.
type ExperimentalRouteRecord<
  Name extends string,
  ParamsRaw,
  Params,
  ChildrenNames extends string = never,
> = {
  name: Name
  path: string
  paramsRaw: ParamsRaw
  params: Params
  childrenNames: ChildrenNames
}

type RouteNamedMap = {
  'optional-number': ExperimentalRouteRecord<
    'optional-number',
    { id?: number | null },
    { id: number | null }
  >
  'optional-string': ExperimentalRouteRecord<
    'optional-string',
    { slug?: string | null },
    { slug: string | null }
  >
  'custom-raw': ExperimentalRouteRecord<
    'custom-raw',
    { value: { input: string } },
    { value: number }
  >
  // id is a path param, page a query param
  user: ExperimentalRouteRecord<
    'user',
    { id: number; page?: number },
    { id: number; page: number }
  >
  // query params, matching the generated types
  list: ExperimentalRouteRecord<
    'list',
    { page?: number | undefined; q: string },
    { page: number; q: string }
  >
  users: ExperimentalRouteRecord<'users', {}, {}, 'users-detail'>
  'users-detail': ExperimentalRouteRecord<
    'users-detail',
    { id: number },
    { id: number }
  >
}

type RouteFileInfoMap = {
  'src/pages/user.vue': {
    routes: 'user'
    views: never
    pathParamNames: 'id'
  }
  'src/pages/users.vue': {
    routes: 'users' | 'users-detail'
    views: never
    pathParamNames: never
  }
}

declare module 'vue-router' {
  interface TypesConfig {
    Router: EXPERIMENTAL_Router
    RouteNamedMap: RouteNamedMap
    _RouteFileInfoMap: RouteFileInfoMap
    _AutoResolver: EXPERIMENTAL_ResolverDynamic
  }
}

describe('Router conditional via TypesConfig', () => {
  const router = useRouter()
  it('resolves to EXPERIMENTAL_Router when augmented', () => {
    expectTypeOf(router).toEqualTypeOf<EXPERIMENTAL_Router>()
  })

  it('options shape follows the augmented Router', () => {
    expectTypeOf(router.options).toEqualTypeOf<EXPERIMENTAL_RouterOptions>()
  })

  it('uses the auto resolver when one is configured', () => {
    expectTypeOf<
      EXPERIMENTAL_RouterOptions['resolver']
    >().toEqualTypeOf<EXPERIMENTAL_ResolverDynamic>()
    expectTypeOf(
      router.options.resolver
    ).toEqualTypeOf<EXPERIMENTAL_ResolverDynamic>()
  })
})

describe('Instance types', () => {
  it('follows the augmented router in $router and $route', () => {
    defineComponent({
      methods: {
        check() {
          expectTypeOf(this.$router).toEqualTypeOf<EXPERIMENTAL_Router>()
          expectTypeOf(this.$route.matched[0]!.path).toEqualTypeOf<
            MatcherPatternPath | undefined
          >()
        },
      },
    })
  })
})

describe('optional path params', () => {
  const router = useRouter()

  it('accepts numeric values and null', () => {
    router.push({ name: 'optional-number' })
    router.replace({ name: 'optional-number' })
    router.resolve({ name: 'optional-number' })
    router.push({ name: 'optional-number', params: {} })
    router.replace({ name: 'optional-number', params: {} })
    router.resolve({ name: 'optional-number', params: {} })
    router.push({ name: 'optional-number', params: { id: 42 } })
    router.replace({ name: 'optional-number', params: { id: 42 } })
    router.resolve({ name: 'optional-number', params: { id: 42 } })
    router.push({ name: 'optional-number', params: { id: null } })
    router.replace({ name: 'optional-number', params: { id: null } })
    router.resolve({ name: 'optional-number', params: { id: null } })
  })

  it('rejects undefined and empty strings for numeric params', () => {
    // @ts-expect-error: optional numeric params use null, not undefined
    router.push({ name: 'optional-number', params: { id: undefined } })
    // @ts-expect-error: optional numeric params use null, not undefined
    router.replace({ name: 'optional-number', params: { id: undefined } })
    // @ts-expect-error: optional numeric params use null, not undefined
    router.resolve({ name: 'optional-number', params: { id: undefined } })
    // @ts-expect-error: empty strings are not numeric params
    router.push({ name: 'optional-number', params: { id: '' } })
    // @ts-expect-error: empty strings are not numeric params
    router.replace({ name: 'optional-number', params: { id: '' } })
    // @ts-expect-error: empty strings are not numeric params
    router.resolve({ name: 'optional-number', params: { id: '' } })
  })

  it('accepts strings, empty strings, and null', () => {
    router.push({ name: 'optional-string', params: { slug: 'hello' } })
    router.replace({ name: 'optional-string', params: { slug: 'hello' } })
    router.resolve({ name: 'optional-string', params: { slug: 'hello' } })
    router.push({ name: 'optional-string', params: { slug: '' } })
    router.replace({ name: 'optional-string', params: { slug: '' } })
    router.resolve({ name: 'optional-string', params: { slug: '' } })
    router.push({ name: 'optional-string', params: { slug: null } })
    router.replace({ name: 'optional-string', params: { slug: null } })
    router.resolve({ name: 'optional-string', params: { slug: null } })
  })

  it('rejects undefined for string params', () => {
    // @ts-expect-error: optional string params use null, not undefined
    router.push({ name: 'optional-string', params: { slug: undefined } })
    // @ts-expect-error: optional string params use null, not undefined
    router.replace({ name: 'optional-string', params: { slug: undefined } })
    // @ts-expect-error: optional string params use null, not undefined
    router.resolve({ name: 'optional-string', params: { slug: undefined } })
  })
})

describe('named locations without params', () => {
  const router = useRouter()

  it('rejects routes with required params', () => {
    // @ts-expect-error: id is required
    router.push({ name: 'user' })
    // @ts-expect-error: id is required
    router.replace({ name: 'user' })
    // @ts-expect-error: id is required
    router.resolve({ name: 'user' })
    // @ts-expect-error: id is required
    useLink({ to: { name: 'user' } })
    // @ts-expect-error: id is required
    ;({ to: { name: 'user' } }) satisfies UseLinkOptions
    // @ts-expect-error: the q query param is required
    router.push({ name: 'list' })
    router.push({ name: 'user', params: { id: 1 } })
    router.replace({ name: 'user', params: { id: 1 } })
    router.resolve({ name: 'user', params: { id: 1 } })
    useLink({ to: { name: 'user', params: { id: 1 } } })
    router.push({ name: 'list', params: { q: 'a' } })
  })

  it('accepts routes without required params', () => {
    router.push({ name: 'users' })
    router.replace({ name: 'users' })
    router.resolve({ name: 'users' })
    useLink({ to: { name: 'users' } })
    useLink({ to: { name: 'optional-string' } })
  })

  it('accepts relative locations without a name', () => {
    router.push({ query: { a: '1' } })
    router.resolve({ hash: '#a' })
    router.push({ params: { id: 2 } })
  })
})

describe('custom raw path params', () => {
  const router = useRouter()

  it('accepts the custom input type', () => {
    router.push({ name: 'custom-raw', params: { value: { input: '42' } } })
    router.replace({ name: 'custom-raw', params: { value: { input: '42' } } })
    router.resolve({ name: 'custom-raw', params: { value: { input: '42' } } })
  })

  it('rejects normalized values and automatic null widening', () => {
    // @ts-expect-error: raw parser input does not include undefined
    router.push({ name: 'custom-raw', params: { value: undefined } })
    // @ts-expect-error: raw parser input takes an object, not an empty string
    router.replace({ name: 'custom-raw', params: { value: '' } })
    // @ts-expect-error: the raw parser takes an object, not its numeric output
    router.push({ name: 'custom-raw', params: { value: 42 } })
    // @ts-expect-error: the raw parser takes an object, not its numeric output
    router.replace({ name: 'custom-raw', params: { value: 42 } })
    // @ts-expect-error: the raw parser takes an object, not its numeric output
    router.resolve({ name: 'custom-raw', params: { value: 42 } })
    // @ts-expect-error: raw parser input does not include null
    router.push({ name: 'custom-raw', params: { value: null } })
    // @ts-expect-error: raw parser input does not include null
    router.replace({ name: 'custom-raw', params: { value: null } })
    // @ts-expect-error: raw parser input does not include null
    router.resolve({ name: 'custom-raw', params: { value: null } })
  })
})

describe('query params', () => {
  const router = useRouter()

  it('removes params with a default using undefined', () => {
    router.push({ name: 'list', params: { q: 'a', page: undefined } })
    // @ts-expect-error: null renders `?page`, it does not remove it
    router.push({ name: 'list', params: { q: 'a', page: null } })
    // @ts-expect-error: required params without a default cannot be removed
    router.push({ name: 'list', params: { q: undefined } })
  })
})

describe('route.query', () => {
  it('can be undefined for a missing key', () => {
    expectTypeOf(useRoute().query.q).toEqualTypeOf<string[] | undefined>()
  })
})

describe('route locations', () => {
  const router = useRouter()
  // a group record has no path
  type MatchedPath = MatcherPatternPath | undefined

  it('contains experimental records in matched', () => {
    expectTypeOf(
      router.currentRoute.value.matched[0]!.path
    ).toEqualTypeOf<MatchedPath>()
    expectTypeOf(useRoute().matched[0]!.path).toEqualTypeOf<MatchedPath>()
    expectTypeOf(
      router.resolve('/').matched[0]!.path
    ).toEqualTypeOf<MatchedPath>()
  })

  it('narrows by name', () => {
    expectTypeOf(useRoute('user').params).toEqualTypeOf<{
      id: number
      page: number
    }>()
    const to = router.resolve({ name: 'user', params: { id: 1 } })
    expectTypeOf(to.params).toEqualTypeOf<{ id: number; page: number }>()
    expectTypeOf(to.href).toEqualTypeOf<string>()
  })

  it('accepts maps with numeric params in the typed helpers', () => {
    expectTypeOf<
      EXPERIMENTAL_RouteLocationNormalizedTyped<RouteNamedMap, 'user'>['params']
    >().toEqualTypeOf<{ id: number; page: number }>()
    expectTypeOf<
      EXPERIMENTAL_RouteLocationResolvedTyped<RouteNamedMap, 'user'>['params']
    >().toEqualTypeOf<{ id: number; page: number }>()
  })

  it('resolves against the current route or a resolved location', () => {
    router.resolve('/a', useRoute())
    router.resolve('/a', router.resolve('/b'))
  })

  it('passes experimental locations to guards and hooks', () => {
    router.beforeEach((to, from) => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
      expectTypeOf(from.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    router.beforeResolve(to => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    router.afterEach((to, from) => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
      expectTypeOf(from.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    router.onError((_error, to) => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    onBeforeRouteLeave(to => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    onBeforeRouteUpdate(to => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
    onRouteRendered((to, from) => {
      expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
      expectTypeOf(from.matched[0]!.path).toEqualTypeOf<MatchedPath>()
    })
  })

  it('passes experimental locations to redirect functions', () => {
    normalizeRouteRecord({
      name: 'user',
      path: new MatcherPatternPathStatic('/'),
      redirect: (to, from) => {
        expectTypeOf(to.matched[0]!.path).toEqualTypeOf<MatchedPath>()
        expectTypeOf(from.matched[0]!.path).toEqualTypeOf<MatchedPath>()
        return '/'
      },
    })
  })
})

describe('useScrollRestoration', () => {
  it('accepts reactive manual options', () => {
    useScrollRestoration({ manual: ref(true) })
    useScrollRestoration({ manual: () => true })
  })
})

describe('route record props', () => {
  const User = defineComponent({
    props: {
      id: { type: Number, required: true },
      page: Number,
      label: String,
    },
  })
  const Aside: FunctionalComponent<{ title: string }> = () => null
  const Search = defineComponent({
    props: { query: { type: String, required: true } },
  })
  const path = new MatcherPatternPathStatic('/')

  it('accepts `true` when the params match the props', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: { default: true },
    })
    // lazy components are unwrapped
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: async () => ({ default: User }) },
      props: { default: true },
    })
  })

  it('rejects `true` when the params do not match the props', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: Search },
      // @ts-expect-error: params do not contain `query`
      props: { default: true },
    })
    normalizeRouteRecord({
      name: 'users',
      path,
      components: { default: Search },
      // @ts-expect-error: no route passes `query`
      props: { default: true },
    })
  })

  it('types the route location of the function form', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: {
        default: to => {
          expectTypeOf(to.name).toEqualTypeOf<'user'>()
          expectTypeOf(to.params).toEqualTypeOf<{ id: number; page: number }>()
          return { id: to.params.id }
        },
      },
    })
  })

  it('includes the children of the route in the location', () => {
    normalizeRouteRecord({
      name: 'users',
      path,
      components: { default: User },
      props: {
        default: to => {
          expectTypeOf(to.name).toEqualTypeOf<'users' | 'users-detail'>()
          return { id: to.name === 'users-detail' ? to.params.id : 0 }
        },
      },
    })
  })

  it('checks the returned props against the component', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: {
        // @ts-expect-error: id must be a number
        default: to => ({ id: String(to.params.id) }),
      },
    })
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: {
        // @ts-expect-error: id is required
        default: () => ({ label: 'a' }),
      },
    })
  })

  it('checks static props against the component', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: { default: { id: 1, label: 'a' } },
    })
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      // @ts-expect-error: id is required
      props: { default: { label: 'a' } },
    })
  })

  it('checks each named view against its component', () => {
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User, aside: Aside },
      props: { default: true, aside: { title: 'a' } },
    })
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User, aside: Aside },
      props: {
        default: true,
        // @ts-expect-error: params do not contain `title`
        aside: true,
      },
    })
    normalizeRouteRecord({
      name: 'user',
      path,
      components: { default: User },
      props: {
        default: true,
        // @ts-expect-error: no `aside` view
        aside: true,
      },
    })
  })

  it('cannot check `true` on records without a typed name', () => {
    normalizeRouteRecord({
      components: { default: Search },
      props: { default: true },
    })
  })
})

describe('definePage props', () => {
  const User = defineComponent({
    props: { id: { type: Number, required: true }, page: Number },
  })
  const Search = defineComponent({
    props: { query: { type: String, required: true } },
  })

  it('accepts anything without the injected types', () => {
    definePage({ props: true })
    definePage({ props: { anything: 1 } })
    definePage({ props: () => ({ anything: 1 }) })
  })

  it('checks `true` against the params of the file routes', () => {
    definePage<'src/pages/user.vue', typeof User>({ props: true })
    definePage<'src/pages/user.vue', typeof Search>({
      // @ts-expect-error: params do not contain `query`
      props: true,
    })
  })

  it('types the route location of the function form', () => {
    definePage<'src/pages/users.vue', typeof User>({
      props: to => {
        expectTypeOf(to.name).toEqualTypeOf<'users' | 'users-detail'>()
        return { id: to.name === 'users-detail' ? to.params.id : 0 }
      },
    })
    definePage<'src/pages/user.vue', typeof User>({
      // @ts-expect-error: id must be a number
      props: to => ({ id: String(to.params.id) }),
    })
  })

  it('checks static props against the component', () => {
    definePage<'src/pages/user.vue', typeof User>({ props: { id: 1 } })
    definePage<'src/pages/user.vue', typeof User>({
      // @ts-expect-error: id is required
      props: { page: 1 },
    })
  })
})

describe('RouterLinkSlotScope', () => {
  it('contains experimental records in matched', () => {
    expectTypeOf(
      ({} as RouterLinkSlotScope).route.matched[0]!.path
    ).toEqualTypeOf<MatcherPatternPath | undefined>()
  })

  it('narrows by name', () => {
    expectTypeOf<
      RouterLinkSlotScope<'user'>['route']['params']
    >().toEqualTypeOf<{
      id: number
      page: number
    }>()
  })
})

describe('LinkClass', () => {
  it('narrows target and current by name', () => {
    const linkClass: LinkClass = (_state, target, current) => {
      if (target.name === 'user') {
        expectTypeOf(target.params).toEqualTypeOf<{
          id: number
          page: number
        }>()
        expectTypeOf(target.href).toEqualTypeOf<string>()
      }
      if (current.name === 'users-detail') {
        expectTypeOf(current.params).toEqualTypeOf<{ id: number }>()
      }
      expectTypeOf(target.matched[0]!.path).toEqualTypeOf<
        MatcherPatternPath | undefined
      >()
      return null
    }
    linkClass
  })
})
