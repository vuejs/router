# Phase 2: Switch to the experimental router

Goal: replace `createRouter({ routes })` with `experimental_createRouter({ resolver })`. With file-based routing, the resolver comes from `vue-router/auto-resolver`.

Docs: [Experimental router](https://router.vuejs.org/experimental/router-resolver.md), [URL encoding](https://router.vuejs.org/experimental/encoding.md). They show the router setup and describe each behavior change below. Read them first.

Before you start, check [limitations.md](limitations.md).

## 1. Setup

Follow the Installation section of the docs. Then check these points:

- Register `RouterLink` (from `vue-router/experimental`) and `RouterView` (from `vue-router`) with `app.component()`. In a Vapor app, import both from `vue-router/experimental/vapor`. Do this in the test setup too (`global.components`).
- Replace `useLink` imports from `vue-router` with `vue-router/experimental`. Replace `<RouterLink custom>` with a component that calls `useLink()` (`D0003`).
- Add the `TypesConfig.Router` augmentation for a typed `useRouter()`.
- Install `DataLoaderPlugin` and `ScrollRestoration` before `app.use(router)`. If `DataLoaderPlugin` gives a type error with the experimental router, cast at the call and tell the user.

Router options:

| Option                                    | Status                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `routes`                                  | not accepted. Use `resolver`.                                          |
| `parseQuery`                              | ignored. Use query params ([param-parsers.md](param-parsers.md))       |
| `stringifyQuery`                          | only detects duplicate navigations                                     |
| `strict`, `sensitive`, `end`              | ignored. See [Case and trailing slash](#case-and-trailing-slash)       |
| `scrollBehavior`                          | works, but deprecated ([scroll-restoration.md](scroll-restoration.md)) |
| `linkActiveClass`, `linkExactActiveClass` | works                                                                  |

## 2. Fix the app code

### Query values are arrays

Every value in `route.query` is an array: `?q=vue` gives `['vue']`, `?debug` gives `[null]`, a missing key is `undefined`.

- Reads: `route.query.q` becomes `route.query.q?.[0]`, or `String(route.query.q ?? '')`, which also works with the stable router.
- Writes: `{ q: ['vue'] }`. A string still works but warns `D0002`.
- Typed or parsed values: move them to query params in phase 3 ([Migrate query reads](param-parsers.md#3-migrate-query-reads)). They go to `route.params`.

### Relative and named navigation

| Location                                           | Stable router            | Experimental router                               |
| -------------------------------------------------- | ------------------------ | ------------------------------------------------- |
| `{ query }` or `{ hash }` without `name` or `path` | replaces the query       | **merges** with the current query, keeps the hash |
| `{ name }`                                         | keeps the current params | does **not** keep params, query, or hash          |

- To replace the whole query, use a named location: `{ name: route.name, params: route.params, query: {...} }`.
- Pass every required param in named locations: `{ name: '/users/[id]', params: { id: route.params.id } }`.
- A relative location before the first navigation warns `R0130`. Use a name or an absolute path, or wait for `router.isReady()`.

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

The stable router matches `/users/` by default, but the default `trailingSlash: 'never'` does not. Ask the user which behavior to keep.

### Dynamic routing

The router has no `addRoute()`. **Avoid runtime routes**: they have no types and they lose the build-time resolver. First move each `addRoute()` call to build time:

| Use of `addRoute()`             | Build-time replacement                                                    |
| ------------------------------- | ------------------------------------------------------------------------- |
| permission-based routes         | declare all routes, add `meta`, reject in `router.beforeEach()`           |
| routes from a package or module | `beforeWriteFiles(root)` with `root.insertRoute()` or `root.insertFile()` |
| redirects added at runtime      | a page with `definePage({ redirect })`, or a `beforeEach` guard           |
| content pages (CMS)             | one catch-all page that loads the content from the path                   |

Use a dynamic resolver only when no replacement fits, for example when route paths come from a server and need their own components. Tell the user why. Then use `createDynamicResolver()` from `vue-router/experimental` and call `addRoute()`, `removeRoute()`, and `clearRoutes()` on the resolver. See Dynamic routing in the docs.

- Records use `components: { default: X }`, an absolute `path` string, and `parent` (the record that `addRoute()` returns) instead of `children`.
- With file-based routing, start from the generated records: `createDynamicResolver(resolver.getRoutes(), { caseSensitive, trailingSlash })` with the same option values as the plugin.
- Do not call `handleHotUpdate()` from `vue-router/auto-resolver` with a dynamic resolver. It replaces the resolver with the generated one, and the added routes are lost. Without it, a change to the pages reloads the page.

### Other changes

- **Optional params:** remove them with `null`, not `undefined` or `''` (`R0122`). A missing optional param is `null`.
- **Hash:** `route.hash` is not decoded.
- **Nesting:** records have `parent`, not `children`. Change code that reads `route.matched[i].children`.
- **Meta:** `route.meta` merges the meta of all matched records.
- **Not changed:** in-component guards, global guards, `isReady()`, `onError()`, `go()`, `back()`, `forward()`, `<KeepAlive>` and `<Transition>` in `<RouterView>`, named views.

## 3. Check phase 2

- The type check passes with the `TypesConfig.Router` augmentation.
- No `D0001`, `D0002`, `R0008`, `R0122`, or `R0130` in the console.
- Links with only a query or hash give the expected URL.
- Back/forward, redirects, and trailing slash URLs work.
