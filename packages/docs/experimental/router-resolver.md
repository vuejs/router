# Experimental Router

::: warning
The experimental router reflects the explorations of the upcoming major version of Vue Router. It is not production-ready and should be used for testing and feedback purposes only.
:::

The experimental router introduces a new **resolver-based** matching layer that powers stronger typing, file-based routing, and **custom param parsers**.

## Installation

The experimental router lives next to the stable one and is opt-in. You import the factory from `vue-router/experimental` and a resolver (from `vue-router/auto-resolver` when using file-based routing):

```ts{3,4,8}
// src/router/index.ts
import { createWebHistory } from 'vue-router'
import { experimental_createRouter as createRouter } from 'vue-router/experimental'
import { resolver, handleHotUpdate } from 'vue-router/auto-resolver'

export const router = createRouter({
  history: createWebHistory(),
  resolver,
})

if (import.meta.hot) {
  handleHotUpdate(router)
}
```

Since the experimental router doesn't add the `<RouterLink>` and `<RouterView>` components, you need to register them globally:

```ts{3,8,9}
// src/main.ts
import { createApp } from 'vue'
import { RouterLink, RouterView } from 'vue-router/experimental'
import App from './App.vue'
import { router } from './router'

const app = createApp(App)
app.component('RouterLink', RouterLink)
app.component('RouterView', RouterView)
app.use(router)
app.mount('#app')
```

## Options API

The experimental router does not include the Options API of the router: without the plugin, the `beforeRouteEnter`, `beforeRouteUpdate`, and `beforeRouteLeave` component options are not called. `$router` and `$route` are always available. Install the `OptionsApiPlugin` to add the component options:

```ts{2,6}
// src/main.ts
import { OptionsApiPlugin } from 'vue-router/options-api'

const app = createApp(App)
app.use(router)
app.use(OptionsApiPlugin, { router })
```

The guards run at the same steps of the navigation as in the classic router. One difference: the `beforeRouteLeave` and `beforeRouteUpdate` options of a route component run after the guards it adds with `onBeforeRouteLeave()` and `onBeforeRouteUpdate()`. The classic router runs all the option guards first.

## Opt-in to typed `useRouter()` / `useRoute()`

To get a stricter router instance type from `useRouter()`, register your router on `TypesConfig`:

```ts
// src/main.ts
declare module 'vue-router' {
  export interface TypesConfig {
    Router: typeof router
  }
}
```

Route locations then have the experimental types everywhere, e.g. in `useRoute()`, `onBeforeRouteLeave()`, and data loaders. In `route.matched`, each record has a path matcher in `path`, not a string. A group record has no `path`.

## Query values are arrays

In the experimental router, every key in `route.query` has an array value. A key without a value gives `['']`, like a key with an empty value: `?debug` and `?debug=` are the same. A missing key is `undefined`:

```ts
// /search?q=vue&tag=a&tag=b&debug
route.query.q // ['vue']
route.query.tag // ['a', 'b']
route.query.debug // ['']
route.query.page // undefined
```

When you [register the router on `TypesConfig`](#Opt-in-to-typed-useRouter-useRoute-), `route.query` has this type too: each value is `string[] | undefined`.

::: tip Migrate code that reads one value
Use `String()` to get a single string. It converts `['vue']` to `'vue'` and `['']` to `''`. Add `?? ''` for missing keys, because `String(undefined)` is `'undefined'`:

```ts
// /search?q=vue&debug
String(route.query.q ?? '') // 'vue'
String(route.query.debug ?? '') // ''
String(route.query.page ?? '') // ''
```

The same code works with the classic router, where `route.query.q` is `'vue'` or `null`. Several values are joined with commas: `['a', 'b']` gives `'a,b'`.
:::

When you navigate, also pass arrays. A non array value still works, but it shows a deprecation warning in development:

```ts
router.push({ query: { q: ['vue'] } }) // [!code ++]
router.push({ query: { q: 'vue' } }) // [!code --]
```

An empty array is the same as a missing key: `{ tag: [] }` and `{}` give the same location. An empty string gives a key with an empty value: `{ debug: [''] }` gives `?debug=`.

## Custom query parsing

The experimental router does not have the `parseQuery` and `stringifyQuery` options of the classic router. The resolver parses the query because declared query params take part in matching.

To parse and type query values, declare them as [query params](./param-parsers.md#Query-params) with a [param parser](./param-parsers.md). The params of a parent record apply to its children, so you can declare shared query params once in a `_parent.vue` file.

The router always serializes the query with the built-in format. See [URL Encoding](./encoding.md#Query).

Nested query formats such as the one of [`qs`](https://github.com/ljharb/qs) are not supported: `?filter[name]=vue` gives a query key `filter[name]` with the value `vue`.

## Navigation and redirects

Relative locations passed to `router.push()`, `router.replace()`, `router.resolve()`, or `<RouterLink>` use the current route as their base. A relative location is a string that does not start with `/`, or an object without a `name` and without an absolute `path`:

```ts
// Current route: /users/posva
router.push('add') // /users/add
router.push({ path: 'add' }) // /users/add
```

An object without a `name` or `path` keeps the current params, query, and hash unless the object overrides them. The `query` object is merged with the current query. It does not replace it:

```ts
// Each call starts from /search?q=vue#results
router.push({ query: { page: ['2'] } }) // /search?q=vue&page=2#results
router.push({ hash: '#top' }) // /search?q=vue#top
```

To use a different base, pass it as the second argument of `router.resolve()`:

```ts
router.push(router.resolve({ query: { page: ['2'] } }, otherRoute))
```

Named locations do not inherit params, query, or hash from the current route. Use a named location to replace the whole query:

```ts
const route = router.currentRoute.value
router.push({ name: route.name, params: route.params, query: { page: ['2'] } })
// /search?page=2
```

### Encoding

The router normalizes a string location like a browser does with [`new URL()`](https://developer.mozilla.org/en-US/docs/Web/API/URL/URL), so you do not need to encode it yourself. An object location is not normalized: its `path` must already be encoded. Its `query` values and `params` stay decoded because the router encodes them:

```ts
router.push('/café?q=a b') // /caf%C3%A9?q=a+b
router.push({ path: '/caf%C3%A9' }) // [!code ++]
router.push({ path: '/café' }) // [!code --]
router.push({ path: '/search', query: { q: 'a&b' } }) // /search?q=a%26b
router.push({ name: 'user', params: { username: 'eduardo/san martin' } })
// /user/eduardo%2Fsan%20martin
```

See [URL Encoding](./encoding.md) for all the rules, including spaces and `+` in the query.

### Navigation guard redirects

Relative redirects returned by navigation guards use the **target route (`to`)** as their base. This also applies to initial navigation and back/forward navigation:

```ts
router.beforeEach(to => {
  if (to.path === '/users/posva') return 'add'
})
// Navigating to /users/posva redirects to /users/add.
```

An object redirect without a `name` or `path` keeps the target's params, query, and hash unless the redirect overrides them:

```ts
router.beforeEach(to => {
  if (to.path === '/search' && !to.query.page) {
    return { query: { page: ['2'] } }
  }
})
// /search?q=vue#results redirects to /search?q=vue&page=2#results.
```

Named redirects and absolute paths do not inherit params, query, or hash. Supply any required params when returning a named route.

### Route record redirects

A route record's `redirect` must return a named location or an absolute path (starting with `/`). It does not inherit params, query, or hash from the navigation target or current route. Copy values from `to` when you need to keep them:

```ts
// In a page's definePage() call
definePage({
  redirect: to => ({
    path: '/search',
    query: to.query,
    hash: to.hash,
  }),
})
```

## Trailing slash

The `trailingSlash` option of the Vue Router plugin sets how the generated resolver handles a trailing slash. Catch-all routes like `[...path]` are not affected:

| Value               | `/users` | `/users/` | Built path |
| ------------------- | -------- | --------- | ---------- |
| `'never'` (default) | matches  | no match  | `/users`   |
| `'always'`          | no match | matches   | `/users/`  |
| `'ignore'`          | matches  | matches   | `/users`   |

```ts [vite.config.ts]
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import VueRouter from 'vue-router/vite'

export default defineConfig({
  plugins: [VueRouter({ trailingSlash: 'always' }), vue()],
})
```

A repeatable param like `[path]+` is not a catch-all: with `'never'`, `/users/` matches no route. Use `[...path]` to catch all paths.

The router does not redirect a path that does not match. If you need a redirect, add it yourself, for example on your server.

### Static hosts

A static host that serves `/about` from `about/index.html` often redirects `/about` to `/about/`. With `'never'`, the first URL that the router reads then matches no route, or matches the catch-all route if there is one. Links inside the app still work, so you only see the problem when you open or reload the page.

If the host adds the slash, set `trailingSlash: 'always'`. Named locations then build the URL that the host serves. Add the slash to string locations too: `/about/`, not `/about`.

To keep URLs without a trailing slash, use `'never'` and correct the first URL before `app.use(router)`:

```ts{7-9}
// src/router/index.ts
import { createWebHistory } from 'vue-router'
import { experimental_createRouter as createRouter } from 'vue-router/experimental'
import { resolver } from 'vue-router/auto-resolver'

const history = createWebHistory()
// `/about/?a=1#b` -> `/about?a=1#b`
const url = history.location.replace(/^([^?#]+?)\/+(?=[?#]|$)/, '$1')
if (url !== history.location) history.replace(url)

export const router = createRouter({ history, resolver })
```

Do this only on the client: a server redirect that removes the slash can cause a loop with a host that adds it. The host still redirects each time it serves `/about`.

## Passing params as props

Use `props` in `definePage()` to pass props to the page component. It applies only to the view of the page component. For example, `props` in `index@sidebar.vue` applies to the `sidebar` view:

```vue
<!-- src/pages/users/[userId=int].vue -->
<script setup lang="ts">
defineProps<{ userId: number; page: number }>()

definePage({
  params: {
    query: { page: { parser: 'int', default: 1 } },
  },
  // pass route.params (path, query, and hash params) as props
  props: true,
})
</script>
```

`props` accepts these values:

- `true`: pass `route.params` as props **and automatically types `defineProps()`**. This includes the query and hash params.
- `false`: pass no props, same as not declaring `props`.
- An object: pass these static props.
- A function: receives the route location and returns the props.

```ts
definePage({
  props: to => ({ userId: to.params.userId, page: to.params.page + 1 }),
})
```

With the `sfc-typed-router` Volar plugin, TypeScript checks `props` against the params of the route and against the props of the page component. In the example above, `props: true` gives an error if the component declares a required prop that the params do not supply, or if the types do not match (e.g. `userId: string` with the `int` parser).

With `props: true`, the plugin also adds the params of the route to the type of `defineProps()`, so `defineProps<{ extra?: string }>()` is typed as `defineProps<RouteParams & { extra?: string }>()`. At build time, the Vite plugin also declares the params in `defineProps()`, so Vue passes them as props instead of attrs. Runtime declarations like `defineProps(['extra'])` are left untouched: list the params there yourself.

## Active links

`<RouterLink>` and `useLink()` compare the target of a link with the current route. The result has three states:

- `0`: **inactive**.
- `1`: **active**. The link gets `router-link-active`.
- `2`: **exact active**. The link gets `router-link-active`, `router-link-exact-active`, and `aria-current="page"`.

You can change the [classes](#Classes) and [`aria-current`](#aria-current) of each state, or replace the states with your own rules.

### Default behavior

Links compare the matched route records, not the paths. Consider these page components:

```text
src/pages/
├── users/
│   ├── [id]/
│   │   ├── _parent.vue
│   │   ├── index.vue
│   │   └── posts.vue
│   ├── _parent.vue
│   └── index.vue
└── users.create.vue
```

A link is **active** when the last record it matches is in the matched records of the current route, and the current params include all the params of the link. A link to an `index.vue` page component is also active on the other children of its `_parent.vue`, because `index.vue` shares the path of its parent:

- A link to `/users` matches `users/index.vue`. It is active on `/users/1` and `/users/1/posts`, which are rendered inside `users/_parent.vue`.
- A link to `/users/1` is active on `/users/1/posts`. It is not active on `/users/2/posts`, because the `id` param is different.
- A link to `/users` is not active on `/users/create`. The path starts with `/users`, but `users.create.vue` is not rendered inside `users/_parent.vue`.

A link is **exact active** when it matches the last record of the current route and the params are the same.

The params include the query and hash params that the route declares with [param parsers](./param-parsers.md). Other query values and the hash are not compared. An alias and its original record are the same record, and a `redirect` is not followed.

### Classes

The `linkClass` option computes the class of all links. It receives the state of the link, the resolved target of the link, and the current route, and returns any [class value](https://vuejs.org/guide/essentials/class-and-style.html). It replaces the `linkActiveClass` and `linkExactActiveClass` options and the `active-class` and `exact-active-class` props:

```ts
const router = experimental_createRouter({
  // ...
  linkActiveClass: 'active', // [!code --]
  linkExactActiveClass: 'exact-active', // [!code --]
  linkClass: state => ({ active: state > 0, 'exact-active': state > 1 }), // [!code ++]
})
```

Use the state to style each state differently, including inactive links:

```ts
const router = experimental_createRouter({
  // ...
  linkClass: state =>
    state ? 'text-indigo-600 font-bold' : 'text-gray-500 hover:text-gray-700',
})
```

Ignore the state and compare `target` and `current` to use your own rules. For example, to compare the paths, so that a link to `/users` is also active on `/users/create`:

```ts
const router = experimental_createRouter({
  // ...
  linkClass: (_state, target, current) =>
    current.path === target.path
      ? 'router-link-active router-link-exact-active'
      : current.path.startsWith(target.path + '/')
        ? 'router-link-active'
        : null,
})
```

The `link-class` prop replaces the `linkClass` option for one link:

```vue-html
<RouterLink to="/" :link-class="state => state > 1 ? 'underline' : null">
  Home
</RouterLink>
```

### `aria-current`

An exact active link gets `aria-current="page"`. The `aria-current-value` prop changes the value. To use your own rules, set the attribute yourself: it replaces the default one, and `undefined` removes it. For example, to also mark the active links:

```vue
<script setup lang="ts">
import { useLink } from 'vue-router/experimental'

const { isActive, isExactActive } = useLink({ to: '/users' })
</script>

<template>
  <RouterLink
    to="/users"
    :aria-current="isExactActive ? 'page' : isActive ? 'true' : undefined"
  >
    Users
  </RouterLink>
</template>
```

### Performance

On each navigation, every link calls `linkClass` again. A custom function only needs to avoid expensive work, like calling `router.resolve()`. Compare the properties of `target` and `current` instead. For example, to style the links of the current section with a `section` [meta field](../guide/advanced/meta.md):

```ts
const router = experimental_createRouter({
  // ...
  linkClass: (state, target, current) => ({
    'router-link-active':
      state > 0 ||
      (!!target.meta.section && target.meta.section === current.meta.section),
    'router-link-exact-active': state > 1,
  }),
})
```

In long lists, prefer absolute paths or named locations. The `href` of a [relative location](#Navigation-and-redirects) depends on the current route, so every link in the list updates on each navigation:

```vue-html
<RouterLink v-for="page in pages" :to="{ query: { page } }"> <!-- [!code --] -->
<RouterLink v-for="page in pages" :to="{ path: '/posts', query: { page } }"> <!-- [!code ++] -->
  {{ page }}
</RouterLink>
```

## Dynamic routing

`createFixedResolver()` needs all the records when it is created. Use `createDynamicResolver()` to add and remove routes at runtime. It accepts raw route records and normalizes them. A record `path` can be a string with the [classic syntax](../guide/essentials/route-matching-syntax.md): the resolver parses it when the record is added. Param names are not sanitized: if paths come from user input, sanitize them yourself (names like `__proto__` do not work).

```ts
import { createWebHistory } from 'vue-router'
import {
  createDynamicResolver,
  experimental_createRouter as createRouter,
} from 'vue-router/experimental'

const resolver = createDynamicResolver([
  { name: 'home', path: '/', components: { default: Home } },
  { name: 'user', path: '/users/:id(\\d+)', components: { default: User } },
])

const router = createRouter({ history: createWebHistory(), resolver })

const about = resolver.addRoute({
  name: 'about',
  path: '/about',
  components: { default: () => import('./pages/About.vue') },
})
// child records reference their parent record
resolver.addRoute({
  name: 'about-team',
  path: '/about/team',
  components: { default: Team },
  parent: about,
})

resolver.removeRoute('about') // also removes 'about-team'
resolver.removeRoute(about) // same with the record
resolver.clearRoutes()
```

`addRoute()` returns the normalized record. Pass it as the `parent` of child records or to `removeRoute()`. A record with the name of an existing record replaces it. `removeRoute()` also removes the records whose `parent` or `aliasOf` chain includes the removed record. Records that are already normalized, like the ones generated by `vue-router/auto-resolver`, are added as is.

To share a layout or `meta` between routes without a common path, create a group with `normalizeRouteRecord()` and pass it as the `parent` of each record. A group has no `name` and no `path`: it is never matched by itself and `getRoutes()` does not include it, but it is in the `matched` array of its children. Do not pass a group to `addRoute()`. Pass it to `removeRoute()` to remove all of its children:

```ts
import { normalizeRouteRecord } from 'vue-router/experimental'

const admin = normalizeRouteRecord({
  meta: { requiresAuth: true },
  components: { default: AdminLayout },
})
resolver.addRoute({
  name: 'admin-users',
  path: '/users/admin',
  components: { default: AdminUsers },
  parent: admin,
})
resolver.addRoute({
  name: 'settings',
  path: '/settings',
  components: { default: Settings },
  parent: admin,
})

resolver.removeRoute(admin) // removes 'admin-users' and 'settings'
```

Paths are **absolute**: a child record does not inherit the path of its parent. The order you add records in does not matter: the resolver [ranks them by their path](#Route-ranking).

By default, paths are case insensitive and do not match a trailing slash (`/about` does not match `/about/`). Pass the `caseSensitive` and [`trailingSlash`](#Trailing-slash) options as the second argument to change this. A trailing slash in a string path is ignored: the `trailingSlash` option decides. If you also add records generated by `vue-router/auto-resolver`, use the same values as the options of the Vue Router plugin:

```ts
const resolver = createDynamicResolver(routes, {
  caseSensitive: true,
  trailingSlash: 'always',
})
```

::: tip
`<RouterLink>`, `useLink()`, and any `computed()` that calls `router.resolve()` update when you add or remove routes. A link to a route that you add later points to it at once.
:::

### With file-based routing

Set the `resolver` option of the Vue Router plugin to make `vue-router/auto-resolver` export a dynamic resolver instead of a fixed one. It contains the routes of your page components, and it uses the `caseSensitive` and `trailingSlash` options of the plugin for string paths:

```ts
// vite.config.ts
VueRouter({
  resolver: 'dynamic',
})
```

```ts
import { resolver } from 'vue-router/auto-resolver'

resolver.addRoute({
  name: 'plugin-page',
  path: '/plugins/:id',
  components: { default: () => import('./PluginPage.vue') },
})
```

Only the routes of your page components are typed: the names and params of routes added at runtime are not in `RouteNamedMap`. During development, hot module replacement keeps the routes added at runtime. After a hot update, the router uses a new resolver: a `resolver` import that was not reloaded still points to the previous one. Use the resolver passed to the callback of `handleHotUpdate()` if you add routes after a hot update.

### Route ranking

When more than one record matches a URL, the record with the most specific path wins. Take records with these paths:

- `/users`
- `/users/new`
- `/users/:id(\\d+)`
- `/users/:username?`
- `/:pathMatch(.*)`

| URL                  | Matched path        |
| -------------------- | ------------------- |
| `/users`             | `/users`            |
| `/users/new`         | `/users/new`        |
| `/users/42`          | `/users/:id(\\d+)`  |
| `/users/posva`       | `/users/:username?` |
| `/users/posva/repos` | `/:pathMatch(.*)`   |

The resolver compares paths one segment at a time, from left to right. The first segment that is different decides. In a segment, this is the order from first to last:

1. Static text: `new`
2. A param with a custom regexp: `:id(\\d+)`
3. A param: `:username`
4. An optional param: `:username?`
5. A repeatable param: `:tags+`
6. A splat: `:pathMatch(.*)`

If a path ends where another path has an optional param, the shorter path wins: `/users` matches the `/users` record and not `/users/:username?`. If two paths have the same rank, the record you add first wins.

The resolver cannot rank a record with a custom path matcher (a matcher that is not `MatcherPatternPathStatic` or `MatcherPatternPathDynamic`). For these records, use `createFixedResolver()` and set the order yourself.

## With Data Loaders

If you use [Data Loaders](../data-loaders/), install the plugin **before** the router:

```ts
import { DataLoaderPlugin } from 'vue-router/experimental'

app.use(DataLoaderPlugin, { router })
app.use(router)
```

## Migrating with an AI agent %{#migrating-with-an-ai-agent}%

The `vue-router` package ships the [`migrate-v5-experimental-router`](https://github.com/vuejs/router/blob/main/packages/router/skills/migrate-v5-experimental-router/SKILL.md) skill. It moves an app to the experimental router phase by phase: file-based routing, the resolver, param parsers, and scroll restoration. The agent checks the installed version and verifies each phase before it continues.

Install it with the [`skills` CLI](https://skills.sh):

```bash
npx skills add vuejs/router --skill migrate-v5-experimental-router
```

With pnpm 12.11 or later, `pnpm install` already lists the skill for approval and links it into the agent directories of the project.
