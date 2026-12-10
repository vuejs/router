# Phase 0: Audit the app

Find what the app uses before you change code. Write the results as a short list for the user. Mark each item as **OK**, **needs change**, or **blocker**.

## 1. Versions and setup

- `vue-router` must be `>=5`. Check `package.json` and the lockfile.
- `unplugin-vue-router` must be removed. Its imports move to `vue-router/vite`, `vue-router/unplugin`, `vue-router/auto-routes`, `vue-router/experimental`. See the [Vue Router migration guide](https://router.vuejs.org/guide/migration/v4-to-v5.html).
- Find the bundler: Vite, webpack, Rollup, esbuild, Rspack. HMR for routes only works with Vite.
- Find the package manager from the lockfile.

## 2. Search the app

Use the editor's project search or an available text search tool. No specific command is required. Search the consuming app, not the Vue Router repository or the skill directory.

Start from the directory that contains the app's `package.json`. In a monorepo, find the target app and any shared packages that supply its router, routes, or layouts. Check its configured source directories; do not assume they are named `src`. Exclude dependencies, generated files, and build output.

Use these search terms to find candidate code. Check each result in context. Calls and options can span multiple lines, and the app can rename imported functions.

| Area                                 | Search terms and code to inspect                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Router creation and options          | `createRouter`, `experimental_createRouter`, `scrollBehavior`, `parseQuery`, `stringifyQuery`, `linkActiveClass`, `strict`, `sensitive`        |
| Dynamic routing: blocker for phase 2 | `addRoute`, `removeRoute`, `clearRoutes`, `hasRoute`, `getRoutes`, `setupLayouts`; changes to route arrays through `push` or `unshift`         |
| Record features that change          | `beforeEnter`, `props`, `alias`, `redirect`, `children` in route records                                                                       |
| Param patterns                       | Route paths with custom patterns such as `:id(\\d+)`; `Number`, `parseInt`, or type assertions used with route params                          |
| Query reads                          | Reads from `route.query`, including indexed access, destructuring, and renamed route variables                                                 |
| Navigation that changes meaning      | `push`, `replace`, and `resolve` calls with object locations; params without a name; named locations that rely on current params; query values |
| In-component guards and meta         | `onBeforeRouteLeave`, `onBeforeRouteUpdate`, `beforeRouteEnter`, `beforeRouteLeave`, `beforeRouteUpdate`, and route meta reads                 |

## 3. Classify the findings

| Finding                                        | Status                          | Where to fix                                                                   |
| ---------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------ |
| `addRoute` / `removeRoute` / `clearRoutes`     | blocker for phase 2             | [limitations.md](limitations.md#dynamic-routing)                               |
| `setupLayouts(routes)` or `routes.push(...)`   | blocker for phase 2             | [limitations.md](limitations.md#dynamic-routing)                               |
| `beforeEnter`                                  | needs change in phase 2         | [experimental-router.md](experimental-router.md#beforeenter)                   |
| `props` on records                             | needs change in phase 2         | [experimental-router.md](experimental-router.md#props)                         |
| `parseQuery` / `stringifyQuery`                | needs change in phase 2         | [experimental-router.md](experimental-router.md#query-values-are-arrays)       |
| `route.query.x` read as a string               | needs change in phase 2         | [experimental-router.md](experimental-router.md#query-values-are-arrays)       |
| `push({ params })` without `name`              | needs change in phase 2         | [experimental-router.md](experimental-router.md#relative-and-named-navigation) |
| `push({ name })` that relies on current params | needs change in phase 2         | [experimental-router.md](experimental-router.md#relative-and-named-navigation) |
| relative `redirect` on a record                | needs change in phase 2         | [experimental-router.md](experimental-router.md#redirects)                     |
| `:id(\\d+)` or `Number(route.params.id)`       | optional, phase 3               | [param-parsers.md](param-parsers.md)                                           |
| `scrollBehavior`                               | optional, phase 4               | [scroll-restoration.md](scroll-restoration.md)                                 |
| `children`, `alias`, named views, `meta`       | OK, file conventions cover them | [file-based-routing.md](file-based-routing.md)                                 |
| in-component guards                            | OK, they still run              |                                                                                |

## 4. Make a route map

Summarize the affected routes and exceptions. Include paths, names, component files, params, meta, redirects, aliases, and guards where they affect the migration. Use this map to name files in phase 1 and choose verification cases. Make a full table only when the migration needs a record-by-record map.

Example:

| Path               | Name        | Component            | Notes                      |
| ------------------ | ----------- | -------------------- | -------------------------- |
| `/`                | `home`      | `views/Home.vue`     |                            |
| `/users`           | `users`     | `views/Users.vue`    | layout, has `<RouterView>` |
| `/users/:id(\\d+)` | `user`      | `views/User.vue`     | `props: true`              |
| `/admin`           |             | `layouts/Admin.vue`  | `meta.requiresAuth`        |
| `/:pathMatch(.*)*` | `not-found` | `views/NotFound.vue` |                            |

## 5. Set the migration scope

Use the phases requested by the user. Ask which phases to do only when the request is unclear. Common scopes:

- "File-based routing only": do phase 1, keep the stable router.
- "Typed params": phases 1 to 3.
- "Only fix scroll": phase 4 alone, with the stable router.
- "No file-based routing, but the new matcher": phase 2 with a hand-written resolver ([fixed-resolver.md](fixed-resolver.md)).
