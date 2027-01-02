# Phase 2: Switch to the experimental router

Goal: replace `createRouter({ routes })` with `experimental_createRouter({ resolver })`. With file-based routing, the resolver comes from `vue-router/auto-resolver`.

Docs: [Experimental router](https://router.vuejs.org/experimental/router-resolver.md), [URL encoding](https://router.vuejs.org/experimental/encoding.md). They show the router setup and describe each behavior change below. Read them first.

Before you start, check [limitations.md](limitations.md).

## 1. Setup

Follow the Installation section of the docs. Then check these points:

- Register `RouterLink` and `RouterView` from `vue-router/experimental` with `app.component()`. In a Vapor app, import both from `vue-router/experimental/vapor`.
- Change the routers in tests and stories too: see [tests.md](tests.md).
- Import `useLink` from `vue-router/experimental`, also in the auto-import config ([rule 9](../SKILL.md#rules)). Replace `<RouterLink custom>` with a component that calls `useLink()` (`D0003`).
- Replace `active-class` and `exact-active-class` props on `<RouterLink>` with `:link-class`. It takes a function that receives the state of the link: `0` inactive, `1` active, `2` exact active. A class name string is a runtime `TypeError`. A custom function replaces the default classes: keep `router-link-exact-active` if the app styles it. For `active-class="active"`, write `:link-class="state => ({ active: state > 0, 'router-link-exact-active': state > 1 })"`. Use `state > 1` for `exact-active-class`.
- UI libraries: components that call `useLink()` on the registered `RouterLink` (Vuetify) use the experimental one. Components that import `RouterLink` from `vue-router` (Nuxt UI) use the stable one: links navigate, but check the active classes.
- Add the `TypesConfig.Router` augmentation for a typed `useRouter()`.
- Add `RouterLink: typeof RouterLink` and `RouterView: typeof RouterView` to the same augmentation, with the components that the app registers. Without them, templates use the types of the stable components: `:link-class` is a type error and `active-class` is accepted.
- Install `DataLoaderPlugin` and `ScrollRestoration` before `app.use(router)`. If `DataLoaderPlugin` gives a type error with the experimental router, cast at the call and tell the user.

Router options:

| Option                                    | Status                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `routes`                                  | not accepted. Use `resolver`.                                                |
| `parseQuery`                              | removed. Use query params ([param-parsers.md](param-parsers.md))             |
| `stringifyQuery`                          | removed. The router uses its own serializer                                  |
| `strict`, `sensitive`, `end`              | ignored. See [Case and trailing slash](#case-and-trailing-slash)             |
| `scrollBehavior`                          | works, but deprecated ([scroll-restoration.md](scroll-restoration.md))       |
| `linkActiveClass`, `linkExactActiveClass` | removed. Use `linkClass` (Active links in the docs), and return both classes |

## 2. Fix the app code

### Query values are arrays

Every value in `route.query` is an array: `?q=vue` gives `['vue']`, and a missing key is `undefined`.

- Reads: `route.query.q` becomes `route.query.q?.[0]`, or `String(route.query.q ?? '')`, which also works with the stable router. The item type includes `null`: where the code expects `string | undefined`, write `route.query.q?.[0] ?? undefined`.
- `typeof route.query.q === 'string'` is now always `false`, and the type check does not report it. Replace it with `route.query.q?.[0]`.
- Writes: `{ q: ['vue'] }`. A string still works but warns `D0002`.
- Change one key: `router.push({ query: { q: ['vue'] } })` keeps the other keys, and `{ query: { q: undefined } }` removes only `q`. This replaces `{ query: { ...route.query, q } }`.
- Typed or parsed values: move them to query params in phase 3 ([Migrate query reads](param-parsers.md#3-migrate-query-reads)). They go to `route.params`.

### Relative and named navigation

| Location                                           | Stable router            | Experimental router                               |
| -------------------------------------------------- | ------------------------ | ------------------------------------------------- |
| `{ query }` or `{ hash }` without `name` or `path` | replaces the query       | **merges** with the current query, keeps the hash |
| `{ name }`                                         | keeps the current params | does **not** keep params, query, or hash          |

- To replace the whole query, add the current path: `router.push({ path: route.path, query: {} })` clears it. `router.push({ query: {} })` keeps it.
- Pass every required param in named locations: `{ name: '/users/[id]', params: { id: route.params.id } }`. The type check reports named locations without their required params.

Check `<RouterLink :to>` and `useLink()` too.

### Redirects

- **Record redirects** (`definePage({ redirect })`) must give a name or an absolute path (`R0008`). They do not keep params, query, or hash. Copy them from `to`: `redirect: to => ({ path: '/search', query: to.query, hash: to.hash })`.
- **Guard redirects** can be relative. They use the target route `to` as the base.

### `beforeEnter`

`beforeEnter` is not in the record type. It still runs, but warns `D0001`. Move the check to `meta` and a global guard:

```ts
// pages/admin.vue
definePage({ meta: { requiresAuth: true } })

// router.ts
router.beforeEach(to => {
  if (to.meta.requiresAuth && !isLoggedIn()) return '/login'
})
```

### Options API

`$router` and `$route` always work. The `beforeRouteEnter`, `beforeRouteUpdate`, and `beforeRouteLeave` component options run only with `OptionsApiPlugin`.

- Prefer the Composition API: `useRouter()`, `useRoute()`, `onBeforeRouteLeave()`, `onBeforeRouteUpdate()`. There is no `onBeforeRouteEnter()`: replace each `beforeRouteEnter` as [before-route-enter.md](before-route-enter.md) shows.
- If the app has many of these options, install `OptionsApiPlugin` from `vue-router/options-api` after `app.use(router)`: `app.use(OptionsApiPlugin, { router })`. Tell the user that this is a step, not the target.

### `props`

`definePage({ props })` works: `true`, an object, or a function. It applies to the view of the page file. With `props: true`, the query and hash params are props too. See Passing params as props in the docs.

### Case and trailing slash

The generated resolver uses the `caseSensitive` and `trailingSlash` plugin options, not the router options.

| Stable router option         | Plugin option                      |
| ---------------------------- | ---------------------------------- |
| `sensitive: false` (default) | `caseSensitive: false`             |
| `sensitive: true`            | `caseSensitive: true`              |
| `strict: false` (default)    | `trailingSlash: 'ignore'`          |
| `strict: true`               | `trailingSlash: 'never'` (default) |

The stable router matches `/users/` by default, but the default `trailingSlash: 'never'` does not. In this phase, keep the behavior of the stable router: do not ask the user. Phase 5 changes it to the v6 defaults ([v6-defaults.md](v6-defaults.md)).

Only splats (`[...path]`, `[[...path]]+`) ignore `trailingSlash`. A repeatable param such as `[any]+` is not a catch-all: with `'never'`, `/users/` matches no route and shows a blank page, not the 404 page. Apps use `[any]+` to keep `/` raw in the URL, but splats now keep it raw too: replace `[any]+` with a splat.

### Dynamic routing

The router has no `addRoute()`. **Avoid runtime routes**: they have no types, and the dynamic resolver adds path parsing and ranking to the bundle. The generated fixed resolver is much smaller. First move each `addRoute()` call to build time:

| Use of `addRoute()`             | Build-time replacement                                                    |
| ------------------------------- | ------------------------------------------------------------------------- |
| permission-based routes         | declare all routes, add `meta`, reject in `router.beforeEach()`           |
| routes from a package or module | `beforeWriteFiles(root)` with `root.insertRoute()` or `root.insertFile()` |
| redirects added at runtime      | a page with `definePage({ redirect })`, or a `beforeEach` guard           |
| content pages (CMS)             | one catch-all page that loads the content from the path                   |
| routes for one build only       | all pages in all builds, a `meta` flag, reject in `router.beforeEach()`   |

When one path needs a different component per build, switch with the build flag in the page: `const View = FLAG ? defineAsyncComponent(() => import('./A.vue')) : defineAsyncComponent(() => import('./B.vue'))`. The other builds emit the unused chunks but never load them. Tell the user.

Use a dynamic resolver only for routes that are not known at build time, for example when route paths come from a server and need their own components. Tell the user why. Then call `addRoute()`, `removeRoute()`, and `clearRoutes()` on the resolver. See Dynamic routing in the docs.

- Records use `components: { default: X }`, an absolute `path` string, and `parent` (the record that `addRoute()` returns) instead of `children`.
- With file-based routing, set `resolver: 'dynamic'` in the plugin options. `vue-router/auto-resolver` then exports a dynamic resolver with the routes of the pages. Only these routes are typed.
- HMR keeps the added routes, but a hot update creates a new resolver. To add routes after a hot update, use the resolver that the `handleHotUpdate()` callback receives.

### Other changes

- **Optional params:** remove them with `null`, not `undefined` or `''` (`R0122`).
- **Hash:** `route.hash` is not decoded.
- **Nesting:** records have `parent`, not `children`. Change code that reads `route.matched[i].children`.
- **Matched records:** `route.matched[i].path` is a path matcher, not a string, and a group record has no `path`. Change code that compares or joins it (breadcrumbs, `r.path === '/admin'`). Use `meta` or the route name.
- **Nested query:** `qs` formats are not supported: `?filter[name]=vue` gives the key `filter[name]`. Use a custom query param parser in phase 3.
- **Not changed:** `onBeforeRouteLeave()`, `onBeforeRouteUpdate()`, global guards, `isReady()`, `onError()`, `go()`, `back()`, `forward()`, `<KeepAlive>` and `<Transition>` in `<RouterView>`, named views.

## 3. Check phase 2

- The type check passes with the `TypesConfig` augmentation (`Router`, `RouterLink`, and `RouterView`).
- No `D0001`, `D0002`, `R0008`, or `R0122` in the console.
- Links with only a query or hash give the expected URL.
- Back/forward, redirects, and trailing slash URLs work.
