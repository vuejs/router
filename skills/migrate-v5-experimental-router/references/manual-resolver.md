# Resolver without file-based routing

Use this only when the app cannot use file-based routing. File-based routing gives typed routes, `definePage()`, and HMR: recommend it first. All imports come from `vue-router/experimental`.

Docs: Dynamic routing and Route ranking in [Experimental router](https://router.vuejs.org/experimental/router-resolver.md).

## `createDynamicResolver()` (start here)

It accepts paths with the classic syntax (`/users/:id(\\d+)`) and ranks the records like the stable router. Most of the routes array can stay the same. Add all the routes once, when you create the router. Add routes later only if the app really needs it (see [Dynamic routing](experimental-router.md#dynamic-routing)).

```ts
// src/router.ts
import { createWebHistory } from 'vue-router'
import {
  experimental_createRouter,
  createDynamicResolver,
  normalizeRouteRecord,
} from 'vue-router/experimental'

const resolver = createDynamicResolver()

const users = resolver.addRoute({
  name: 'users',
  path: '/users',
  components: { default: () => import('./layouts/Users.vue') },
  meta: { requiresAuth: true },
})
const user = resolver.addRoute({
  name: 'user',
  path: '/users/:id(\\d+)', // full path, not relative to the parent
  components: { default: () => import('./pages/User.vue') },
  props: { default: true },
  parent: users,
})
// alias: a full record with the same name and aliasOf the original.
// Do not spread a normalized record: the path string is then ignored.
resolver.addRoute({
  name: 'user',
  path: '/u/:id(\\d+)',
  components: { default: () => import('./pages/User.vue') },
  props: { default: true },
  meta: { requiresAuth: true },
  parent: users,
  aliasOf: user,
})

// group: a layout or meta without a URL segment. Never pass it to addRoute()
const admin = normalizeRouteRecord({
  components: { default: () => import('./layouts/Admin.vue') },
})
resolver.addRoute({
  name: 'dashboard',
  path: '/dashboard',
  components: { default: () => import('./pages/Dashboard.vue') },
  parent: admin,
})

resolver.addRoute({
  name: 'not-found',
  path: '/:pathMatch(.*)*',
  components: { default: () => import('./pages/NotFound.vue') },
})

export const router = experimental_createRouter({
  history: createWebHistory(),
  resolver,
})
```

Pass the old router options as the second argument: `createDynamicResolver(records, { caseSensitive, trailingSlash })`. See [Case and trailing slash](experimental-router.md#case-and-trailing-slash).

## Translate a stable record

| Stable record                  | Experimental record                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `component: X`                 | `components: { default: X }`                                                                    |
| `children: [child]`            | `parent: <record returned by addRoute()>`, full child `path`                                    |
| `path: ''` child               | the parent path                                                                                 |
| `alias: '/b'`                  | an extra record with the same `name` and `aliasOf`, repeating `meta`, `props`, and `components` |
| `redirect: '/x'` or `{ name }` | same. Relative redirects are not allowed (`R0008`)                                              |
| `props: true`                  | `props: { default: true }`, one entry per view                                                  |
| `beforeEnter`                  | `meta` + `router.beforeEach()`                                                                  |
| record without `name`          | add a `name`, or make it a group                                                                |

## `createFixedResolver()` (only when needed)

Use a fixed resolver only for custom path matchers, which `createDynamicResolver()` cannot rank (`R0133`), or to set the match order yourself. The first record that matches wins.

- Build each record with `normalizeRouteRecord()` and pass the matchable ones (with `name` and `path`) to `createFixedResolver([...])`.
- Build path matchers with `parseClassicPath('/users/:id', { caseSensitive, trailingSlash })`, or with `MatcherPatternPathStatic` and `MatcherPatternPathDynamic`.
- Query and hash params: `MatcherPatternQueryParam` and `MatcherPatternHashParam`. Parsers: `PARAM_PARSER_INT`, `PARAM_PARSER_BOOL`, or `defineParamParser()`.
- `vue-router/auto-resolver` from the file-based routing plugin generates this code. Use it as an example.

## Test the resolver

Write a unit test: call `router.resolve('/users/42')` and check `name` and `params`. Call `router.resolve({ name: 'user', params: { id: '42' } })` and check `fullPath`.
