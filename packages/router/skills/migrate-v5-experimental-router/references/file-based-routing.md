# Phase 1: File-based routing

Goal: replace the `routes` array with files in `src/pages/`. Keep the **stable** `createRouter()` in this phase. The plugin generates `vue-router/auto-routes` (stable router) and `vue-router/auto-resolver` (experimental router) from the same files.

Docs: [Getting started](https://router.vuejs.org/file-based-routing.md), [File conventions](https://router.vuejs.org/file-based-routing/file-based-routing.md), [Extending routes](https://router.vuejs.org/file-based-routing/extending-routes.md).

## 1. Set up the plugin

If the app already uses file-based routing, check the points below, move the runtime changes to `routes` to the pages (sections 3 and 4), and continue with phase 2.

Follow [Getting started](https://router.vuejs.org/file-based-routing.md). Check these points:

- `VueRouter()` comes before `Vue()` in the bundler plugins.
- Set `caseSensitive: false` to keep the matching of the stable router (`true` if the app uses `sensitive: true`, see [Case and trailing slash](experimental-router.md#case-and-trailing-slash)). Without this option the build warns `B0030`. Phase 5 changes it to `true`, the v6 default.
- Set `compilerOptions.moduleResolution` to `"bundler"` in each `tsconfig` that type checks the app. With `"node"` (`node10`), TypeScript 5 does not find the types of `vue-router/experimental`, `vue-router/options-api`, and `vue-router/auto-resolver` (`TS2307`). TypeScript 6 removes `node10`. `"node16"` and `"nodenext"` also work, but they need file extensions in relative imports. Check the `tsconfig` that the project extends too.
- If the project has more than one Vite config (or a Vitest config, see [tests.md](tests.md)), give the same options to each `VueRouter()` call. They write the same route map. Export one options object and import it in each config.
- Relative paths in the options (`routesFolder`, `dts`) resolve from `root`, which is the `root` of Vite by default (`process.cwd()` with other bundlers). If the Vite `root` is not the project directory (for example `root: 'client'` with the pages in `src/pages`), set `root: fileURLToPath(new URL('.', import.meta.url))` in the shared options. Relative globs in `exclude` resolve from `process.cwd()`: start them with `**/` if a tool runs from another directory.
- Put `dts` in a directory that `tsconfig` includes, and add the Volar plugins (`sfc-route-blocks`, `sfc-typed-router`). They need `vue-tsc` 3. If the project does not have them, recommend them to the user: `sfc-typed-router` types `useRoute()` in each page component with the params of that file. Set `compilerOptions.rootDir` to the `root` of `VueRouter()` (usually the project directory, not `"src"`), or `sfc-typed-router` warns and types each file as all routes. A different `rootDir` gives no warning, and `useRoute()` does not get the params of the file. If `compilerOptions.rootDir` gives `TS6059` (for example `paths` to a sibling package), set the plugin option instead: `{ "name": "vue-router/volar/sfc-typed-router", "options": { "rootDir": "." } }` in `vueCompilerOptions.plugins`. A relative plugin `rootDir` resolves from the directory where `vue-tsc` or the IDE runs, not from the `tsconfig` directory. Tell the user.
- Use the generated routes:

```ts
// src/router.ts
import { createRouter, createWebHistory } from 'vue-router'
import { routes, handleHotUpdate } from 'vue-router/auto-routes'

export const router = createRouter({ history: createWebHistory(), routes })

if (import.meta.hot) {
  handleHotUpdate(router)
}
```

## 2. Move and rename the components

Use the route map from the audit. Move each component to `src/pages/`:

| Route record                                  | File                                            |
| --------------------------------------------- | ----------------------------------------------- |
| `/`                                           | `index.vue`                                     |
| `/about`                                      | `about.vue`                                     |
| `/users` layout with `children`               | `users/_parent.vue` + `users/index.vue`         |
| `/users/:id`                                  | `users/[id].vue`                                |
| `/users/:id?`                                 | `users/[[id]].vue`                              |
| `/files/:path+`                               | `files/[path]+.vue`                             |
| `/files/:path*`                               | `files/[[path]]+.vue`                           |
| `/:pathMatch(.*)*` (404)                      | `[[...path]]+.vue` (array param)                |
| `/:pathMatch(.*)` (404)                       | `[...path].vue` (string param)                  |
| `/users_:id` (param inside a segment)         | `users_[id].vue`                                |
| `/users/create` not inside the `users` layout | `users.create.vue`                              |
| layout without a URL segment                  | `(admin)/_parent.vue` + `(admin)/dashboard.vue` |
| layout for all pages (`setupLayouts()`)       | `(default)/_parent.vue` + pages in `(default)/` |
| named view `aux`                              | `index@aux.vue`                                 |
| one component on several routes               | one page per route (see notes)                  |

Notes:

- The catch-all param gets the file name: `route.params.path`, not `pathMatch`.
- If the app has no 404 page, do not add one unless the user asks. An unknown URL then warns `R0004`, as before.
- When you move pages, also move only the colocated files that only they import (for example a `components/` folder next to the page). Keep shared folders such as `src/components` in place, and fix the relative imports (or use `@/`). Make sure that `exclude` covers colocated folders (the default is `[]`), or each file becomes a route.
- To put the routes of another `routesFolder` inside a group layout, add the group to its prefix: `{ src: 'src/stacks', path: '(default)/stacks/' }`. The URLs do not change.
- Prefer `users/_parent.vue` to a sibling `users.vue`: a route from `_parent.vue` has no name, so nobody can navigate to an empty layout. Do not create both (`B0032`). Without a `users/index.vue`, the stable router still matches `/users` and shows the empty layout, but the experimental router does not match it.
- The default name is the file path, with its groups: `/users/[id]`, `/(admin)/dashboard`. To keep the old names, use `definePage({ name: 'user' })`. Or keep the generated names and fix the `push({ name })` calls: TypeScript shows them.
- When several records use the same component, often with a `props` function, move the component outside `pages/`. Each page reads its own typed params and passes props to the shared component. Use `definePage({ props })` when the props come from params with no other logic.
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

- Do not use `beforeEnter`. Use `meta` and a global guard.
- `<route>` custom blocks also work, but the experimental router ignores their `redirect` and accepts only `props: true` or `false` (`B0038`). Prefer `definePage()`, but see [limitations.md](limitations.md#definepage-meta-at-build-time) for `meta` that `extendRoute()` reads.
- For `meta` on a folder without a component, or for routes from a package, use `extendRoute()` and `beforeWriteFiles()` in the plugin options. `extendRoute()` can also set `route.props` and `route.addParams()` (phase 3, experimental router) for many routes at once. See [Extending routes](https://router.vuejs.org/file-based-routing/extending-routes.md).

## 4. Use `useRoute()` and `useRouter()`

In `<script setup>` components, replace `$route` and `$router` with `useRoute()` and `useRouter()`. With the `sfc-typed-router` Volar plugin, `useRoute()` in a page component (also `_parent.vue` and named views) is typed for that file with no argument. `$route` is typed for all routes, so `$route.params.id` needs a cast or a check.

Do not pass a route name in a page component. The argument is type-only: a stale name still compiles and silently gives the wrong types. `useRoute('/search')` is only for files that are not page components, see [param-parsers.md](param-parsers.md#4-use-the-typed-params). If `useRoute()` in a page component is typed with all routes, fix the plugin or its `rootDir` ([1. Set up the plugin](#1-set-up-the-plugin)) instead of passing a name.

```vue
<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
</script>

<template>
  <p>{{ route.params.id }}</p>
  <button @click="router.back()">Back</button>
</template>
```

Keep `$route` and `$router` in Options API components.

## 5. Runtime changes to `routes`

Changes to the `routes` array and `router.addRoute()` still work with the stable router. Move them to build time before phase 2. See [Dynamic routing](experimental-router.md#dynamic-routing).

## 6. Check phase 1

- Every old URL shows the same component.
- Every `push({ name })` compiles.
- An unknown URL shows the 404 page, or the same result as before if the app has none.
- No `B0030`, `B0032`, or `B0036` in the build output.
