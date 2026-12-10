# Phase 1: File-based routing

Goal: replace the `routes` array with files in `src/pages/`. Keep the **stable** `createRouter()` in this phase. The plugin generates `vue-router/auto-routes` (stable router) and `vue-router/auto-resolver` (experimental router) from the same files.

Docs: [Getting started](https://router.vuejs.org/file-based-routing.md), [File conventions](https://router.vuejs.org/file-based-routing/file-based-routing.md), [Extending routes](https://router.vuejs.org/file-based-routing/extending-routes.md), [HMR](https://router.vuejs.org/file-based-routing/hmr.md), [ESLint](https://router.vuejs.org/file-based-routing/eslint.md).

## 1. Set up the plugin

Follow [Getting started](https://router.vuejs.org/file-based-routing.md). Check these points:

- `VueRouter()` comes before `Vue()` in the bundler plugins.
- Set `caseSensitive: false` to keep the matching of the stable router. Without this option the build warns `B0030`.
- Put `dts` in a directory that `tsconfig` includes, and add the Volar plugins (`sfc-route-blocks`, `sfc-typed-router`).
- Use the generated routes:

```ts
// src/router.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'

export const router = createRouter({ history: createWebHistory(), routes })

if (import.meta.hot) handleHotUpdate(router)
```

## 2. Move and rename the components

Use the route map from the audit. Move each component to `src/pages/`:

| Route record                                  | File                                            |
| --------------------------------------------- | ----------------------------------------------- |
| `/`                                           | `index.vue`                                     |
| `/about`                                      | `about.vue`                                     |
| `/users` layout with `children`               | `users.vue` + `users/index.vue`                 |
| `/users/:id`                                  | `users/[id].vue`                                |
| `/users/:id?`                                 | `users/[[id]].vue`                              |
| `/files/:path+`                               | `files/[path]+.vue`                             |
| `/files/:path*`                               | `files/[[path]]+.vue`                           |
| `/:pathMatch(.*)*` (404)                      | `[[...path]]+.vue` (array param)                |
| `/:pathMatch(.*)` (404)                       | `[...path].vue` (string param)                  |
| `/users_:id` (param inside a segment)         | `users_[id].vue`                                |
| `/users/create` not inside the `users` layout | `users.create.vue`                              |
| layout without a URL segment                  | `(admin)/_parent.vue` + `(admin)/dashboard.vue` |
| named view `aux`                              | `index@aux.vue`                                 |

Notes:

- The catch-all param gets the file name: `route.params.path`, not `pathMatch`.
- A route from `_parent.vue` has no name. A sibling `users.vue` gets a name. Do not create both (`B0032`).
- The default name is the file path, for example `/users/[id]`. To keep the old names, use `definePage({ name: 'user' })`. Or keep the generated names and fix the `push({ name })` calls: TypeScript shows them.
- To keep a custom regexp such as `:id(\\d+)`, use `definePage({ path: '/users/:id(\\d+)' })`. In phase 3 you can replace it with a param parser.

## 3. Move route options into the pages

Use `definePage()` in `<script setup>` for `name`, `path`, `alias`, `meta`, `redirect`, and `props`:

```vue
<script setup lang="ts">
definePage({
  name: 'user',
  alias: ['/u/:id'],
  meta: { requiresAuth: true },
})
</script>
```

- Use only literals and imported values (`B0002`). One call per file (`B0020`).
- Do not use `beforeEnter`. Use `meta` and a global guard.
- `<route>` custom blocks also work, but the experimental router ignores their `props` and `redirect`. Prefer `definePage()`.
- For `meta` on a folder without a component, or for routes from a package, use `extendRoute()` and `beforeWriteFiles()` in the plugin options. See [Extending routes](https://router.vuejs.org/file-based-routing/extending-routes.md).

## 4. Runtime changes to `routes`

The stable router still accepts changes to the `routes` array and `router.addRoute()`. These routes have no types and HMR removes them: add them again in the `handleHotUpdate(router, newRoutes => {})` callback. Before phase 2, move them to build time. See [Dynamic routing](experimental-router.md#dynamic-routing).

## 5. Check phase 1

- Every old URL shows the same component.
- Every `push({ name })` compiles.
- An unknown URL shows the 404 page.
- No `B0030` or `B0032` in the build output.
