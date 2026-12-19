# Phase 0: Audit the app

Find what the app uses before you change code. Give the user a short list. Mark each item **OK**, **needs change**, or **blocker**.

## 1. Versions and setup

- `vue-router` must be `>=5`. Check `package.json` and the lockfile.
- Remove `unplugin-vue-router`. Its imports move to `vue-router/*` entries. See the [migration guide](https://router.vuejs.org/guide/migration/v4-to-v5.md).
- Find the bundler. Route HMR works only with Vite.
- Find `moduleResolution` in each `tsconfig` and the configs that they extend. `"node"` or `"node10"` needs change in phase 1 ([file-based-routing.md](file-based-routing.md#1-set-up-the-plugin)).

## 2. Search the app

Search the app source, not `node_modules`, generated files, or build output. In a monorepo, also search the shared packages that supply routes, layouts, or the router. Look at each result in context: calls can span lines and imports can be renamed.

| Area              | Search for                                                                                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Router options    | `createRouter`, `scrollBehavior`, `parseQuery`, `stringifyQuery`, `qs`, `strict`, `sensitive`, `linkActiveClass`, `linkExactActiveClass`                                                                                 |
| Dynamic routing   | `addRoute`, `removeRoute`, `clearRoutes`, `setupLayouts`, changes to the routes array, routes that depend on a build flag (`import.meta.env`, `define`)                                                                  |
| Guards            | a `next` parameter in navigation guards                                                                                                                                                                                  |
| Record options    | `beforeEnter`, `props`, `alias`, `redirect`, `children`                                                                                                                                                                  |
| Matched records   | `route.matched`, `to.matched`                                                                                                                                                                                            |
| Param patterns    | custom regexps such as `:id(\\d+)`; `Number()`, `parseInt()`, or type casts on `route.params`                                                                                                                            |
| Options API       | `beforeRouteEnter`, `beforeRouteUpdate`, `beforeRouteLeave` options, also in mixins and `defineOptions()`                                                                                                                |
| Links             | `active-class`, `exact-active-class`, `<RouterLink custom>`                                                                                                                                                              |
| Generated routes  | loops or other code that change `routes` from `vue-router/auto-routes` (for example to set `meta`)                                                                                                                       |
| Setup             | every `VueRouter()` call (one per Vite config) and every `app.use(router)` (one per entry)                                                                                                                               |
| Plugin options    | `routesFolder`, `exclude`, `extendRoute`, `beforeWriteFiles`, `watch` in each `VueRouter()` call                                                                                                                         |
| Auto imports      | the `'vue-router'` preset in the `unplugin-auto-import` config                                                                                                                                                           |
| UI libraries      | components with a `to` prop from Vuetify, Nuxt UI, Quasar, or others                                                                                                                                                     |
| Global properties | `$route` and `$router` in `<script setup>` components                                                                                                                                                                    |
| Query reads       | `route.query` and `$route.query`                                                                                                                                                                                         |
| URL state         | `route.hash`; `JSON.parse()` or `.split()` on URL values; parsing helpers; `watch()` on `route.query`; `useRouteQuery`, `useRouteParams`, `useRouteHash` from `@vueuse/router`; URL strings built with template literals |
| Object navigation | `push`, `replace`, `resolve`, `<RouterLink :to>` with `query` or `params` and no `name`; named locations without their params                                                                                            |
| Tests and stories | `createRouter`, `createMemoryHistory`, and route arrays in test files; router decorators and `RouterLink` stubs in Storybook. Do not exclude test files from the other searches                                          |

## 3. Classify the findings

| Finding                                                                                                           | Status                                         | Where to fix                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| `router.addRoute()` / `removeRoute()`                                                                             | needs change in phase 2: move to build time    | [experimental-router.md](experimental-router.md#dynamic-routing)                   |
| `setupLayouts(routes)`, changes to `routes`                                                                       | blocker for phase 2                            | [limitations.md](limitations.md)                                                   |
| a loop that sets `meta` on the generated routes                                                                   | needs change in phase 1: `definePage()`        | [file-based-routing.md](file-based-routing.md#3-move-route-options-into-the-pages) |
| `'vue-router'` auto-import preset                                                                                 | needs change in phase 2                        | [SKILL.md rule 9](../SKILL.md#rules)                                               |
| UI library links                                                                                                  | check in phase 2                               | [experimental-router.md](experimental-router.md#1-setup)                           |
| `beforeEnter`                                                                                                     | needs change in phase 2                        | [experimental-router.md](experimental-router.md#beforeenter)                       |
| `strict`, `sensitive`                                                                                             | needs change in phase 2: keep the behavior     | [experimental-router.md](experimental-router.md#case-and-trailing-slash)           |
| URL matching (case, trailing slash), `next()` in guards                                                           | optional, phase 5                              | [v6-defaults.md](v6-defaults.md)                                                   |
| `beforeRouteUpdate`, `beforeRouteLeave` options                                                                   | needs change in phase 2                        | [experimental-router.md](experimental-router.md#options-api)                       |
| `beforeRouteEnter` option                                                                                         | needs change in phase 2                        | [before-route-enter.md](before-route-enter.md)                                     |
| `linkActiveClass`, `linkExactActiveClass`, `active-class`, `exact-active-class`, `custom` link                    | needs change in phase 2                        | [experimental-router.md](experimental-router.md#1-setup)                           |
| `parseQuery`, `stringifyQuery`, `route.query.x` read as string (`typeof … === 'string'`, `as string`, `String()`) | needs change in phase 2                        | [experimental-router.md](experimental-router.md#query-values-are-arrays)           |
| object location with `query` and no `name` or `path`                                                              | needs change in phase 2                        | [experimental-router.md](experimental-router.md#relative-and-named-navigation)     |
| `push({ name })` that relies on current params                                                                    | needs change in phase 2                        | [experimental-router.md](experimental-router.md#relative-and-named-navigation)     |
| relative `redirect` on a record                                                                                   | needs change in phase 2                        | [experimental-router.md](experimental-router.md#redirects)                         |
| `matched[i].path` or `matched[i].children` read, `qs` query format                                                | needs change in phase 2                        | [experimental-router.md](experimental-router.md#other-changes)                     |
| `:id(\\d+)` or `Number(route.params.id)`                                                                          | optional, phase 3                              | [param-parsers.md](param-parsers.md)                                               |
| URL state code (helpers, sync `watch()`, `@vueuse/router`)                                                        | optional, phase 3: refactor                    | [param-parsers.md](param-parsers.md#5-refactor-the-url-state-code)                 |
| `scrollBehavior`                                                                                                  | optional, phase 4                              | [scroll-restoration.md](scroll-restoration.md)                                     |
| `children`, `alias`, named views, `meta`, `props`                                                                 | OK, files cover them                           | [file-based-routing.md](file-based-routing.md)                                     |
| `$route`, `$router` in `<script setup>`                                                                           | optional, phase 1: `useRoute()`, `useRouter()` | [file-based-routing.md](file-based-routing.md#4-use-useroute-and-userouter)        |
| test routers, Storybook router decorators                                                                         | needs change in phases 1 and 2                 | [tests.md](tests.md)                                                               |
| `$router`, `$route` in Options API, `onBeforeRouteLeave()`, global guards                                         | OK                                             |                                                                                    |

## 4. Make a route map

List each route with its path, name, component, and the options that affect the migration (params, meta, redirect, alias, guards, props). Use it to name the files in phase 1 and to select the test cases. A full table is necessary only for large route lists.

## 5. Set the scope

Do the phases that the user asks for. Ask only if the request is not clear. Common scopes:

- File-based routing only: phase 1 with the stable router.
- Typed params: phases 1 to 3.
- Scroll only: phase 4 with the stable router.
- New router: phases 1 and 2. The experimental router always uses the file-based routing plugin. Without page files, declare the routes in `beforeWriteFiles()`.

## 6. Lock the current behavior

Before you change the router, add tests that must pass before and after each phase. They find URL and navigation changes when you make them, not later in the browser. Show the user the list of tests first, and keep it short: one test for each kind of route and each kind of link.

Assert what must not change: URLs, `href` values, and the rendered pages. Do not assert route names, `route.query` values, or param types: they change on purpose in phases 1, 2, and 3.

| What to lock                                                                                      | How                                                                                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| each route of the route map: a URL shows its page, an unknown URL shows the same result as before | unit test: the app router with `createMemoryHistory()`, `push(url)`, then check the rendered page                  |
| the `href` of each kind of link that the app creates, in all builds                               | unit test: mount the component and read the `href`, or compare `router.resolve(location).href` with the old string |
| redirects, guards, deep links, back/forward                                                       | e2e test, if the project already has e2e tests                                                                     |

Run the new tests with the current router before you change anything. A test that fails then found an existing bug: tell the user, and lock the current behavior or skip the test. Do not fix it during the migration.

Use the test tools of the project. Do not add a new test framework (for example Playwright) unless the user asks. Skip this section for phase 4 alone: test the scroll positions by hand ([scroll-restoration.md](scroll-restoration.md)).
