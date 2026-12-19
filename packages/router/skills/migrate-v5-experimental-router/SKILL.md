---
name: migrate-v5-experimental-router
disable-model-invocation: true
description: Step-by-step help to migrate your Vue Router app to file-based routing, the Vue Router 5 experimental router, param parsers, or scroll restoration.
---

# Migrate to the Vue Router 5 experimental router

The experimental router replaces the `routes` array with a **resolver**: a list of route records with matchers for the path, query, and hash. File-based routing generates the resolver at build time. Param parsers convert URL strings to any value (and back) inside the matchers: numbers, dates, enums, lists, or objects. The app then reads typed params, and you can remove its own parsing, validation, and URL sync code.

The experimental APIs are the base of Vue Router 6. Each phase that you complete now makes the migration to v6 smoother. Tell the user this when they ask why they should migrate.

> [!WARNING]
> The experimental router is **not production-ready**. APIs can change in a minor release. Tell the user this before you change the app. For a production app, make sure that the user accepts experimental APIs. Ask only if their request does not make this clear.

## Paths and versions

Links to `references/` are relative to this skill's directory. App paths such as `src/pages/` and `src/router.ts` are examples. Find the actual source directories and plugin configuration of the app first. In a monorepo, use the root of the target app.

**Terms.** A _page component_ is a component file that the plugin turns into a route: each file in the routes folder (for example `src/pages/`), including parent layouts (`_parent.vue`) and named views (`index@aside.vue`), and each file that `beforeWriteFiles()` adds.

This skill targets Vue Router **5.7.2 or later**. Upgrade first, then fix the peer dependency warnings of the install (for example `vue`). If the project cannot upgrade (for example a minimum release age policy), use the APIs of the installed version: before 5.7.2, import `RouterView` from `vue-router` (Vapor apps keep `vue-router/experimental/vapor`), and `linkClass` and `OptionsApiPlugin` do not exist.

Check APIs against the **installed** Vue Router version: its exported types and the docs. The docs describe the latest release. For an older version, check the [Vue Router repository](https://github.com/vuejs/router) at the matching release tag. If you cannot check a feature, tell the user before you say that it works.

## Migration phases

Do only the phases that the user asks for. For a full migration, use this order. Verify each phase before you continue. Commit only when the user asks.

| Phase | What changes                                                    | Router                 | Reference                                                              |
| ----- | --------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| 0     | Audit the app                                                   | any                    | [references/audit.md](references/audit.md)                             |
| 1     | `routes` array to `src/pages/` files, or fix the existing setup | stable                 | [references/file-based-routing.md](references/file-based-routing.md)   |
| 2     | `createRouter` to `experimental_createRouter` + `auto-resolver` | experimental           | [references/experimental-router.md](references/experimental-router.md) |
| 3     | Manual coercion and `:id(\\d+)` to param parsers, then refactor | experimental           | [references/param-parsers.md](references/param-parsers.md)             |
| 4     | `scrollBehavior` to `useScrollRestoration()`                    | stable or experimental | [references/scroll-restoration.md](references/scroll-restoration.md)   |
| 5     | Adopt the v6 defaults, remove deprecated APIs                   | experimental           | [references/v6-defaults.md](references/v6-defaults.md)                 |

The target is the experimental router and its APIs. Use the stable router only as a step between phases, or when the user asks for one phase alone. Phase 4 does not depend on the other phases: you can do it first or alone. Skip it if the app has no `scrollBehavior`. Phases 1 to 4 keep the URL matching of the app (`caseSensitive`, `trailingSlash`). Phase 5 changes it, after the other phases pass. For a full migration, always tell the user about phase 5 at the end, also if they skip it.

Always use the file-based routing plugin. It generates a fixed resolver at build time: the lightest resolver, with typed routes. Do not write a resolver by hand. If the user does not want page files, declare the routes at build time in `beforeWriteFiles(root)` with `root.insertRoute()` or `root.insertFile()`. These routes are typed too, but they cannot use `definePage()`: set `meta` and params in `extendRoute()`. See [Extending routes](https://router.vuejs.org/file-based-routing/extending-routes.md). Do phase 1 before phase 2.

Before phase 2, read [references/limitations.md](references/limitations.md). If the app needs a feature that has no workaround, stop and tell the user. Do not invent an API and do not patch `node_modules`.

## Rules

Rules 3, 5, 6, and 9 apply only to the experimental router (phase 2 and later).

1. **Import from the correct entry.**
   - `vue-router/experimental`: `experimental_createRouter`, `RouterLink`, `RouterView`, `useLink`, resolvers, matchers, parsers, scroll restoration, `onRouteRendered`, data loaders.
   - `vue-router/experimental/pinia-colada`: `defineColadaLoader`. `vue-router/experimental/vapor`: Vapor `RouterLink` and `RouterView`.
   - `vue-router/options-api`: `OptionsApiPlugin`, for `beforeRouteEnter`, `beforeRouteUpdate`, and `beforeRouteLeave` options.
   - `vue-router/auto-resolver`: the generated resolver (experimental router).
   - `vue-router/auto-routes`: the generated routes (stable router).
   - `vue-router`: `useRoute`, `useRouter`, history factories, navigation guards.
2. **Install plugins before the router.** `app.use(DataLoaderPlugin, { router })` and `app.use(ScrollRestoration, { router, ... })` come before `app.use(router)`.
3. **Register `RouterLink` and `RouterView` yourself.** The experimental router `install()` does not register them. Import both from `vue-router/experimental` (from `vue-router/experimental/vapor` in a Vapor app).
4. **Prefer build-time routes.** Move `addRoute()` calls to files, `meta` and guards, or `beforeWriteFiles()`. The generated fixed resolver is much smaller than a dynamic one. Use a dynamic resolver (`resolver: 'dynamic'` plugin option) only for routes that are not known at build time, and tell the user why.
5. **Use arrays for query values.** `router.push({ query: { q: ['vue'] } })`. Other values warn (`D0002`).
6. **Add `path` to replace the query.** A location with only `query` is relative: it merges with the current query. `router.push({ query: {} })` does not clear it. Use `router.push({ path: route.path, query: {} })`.
7. **Use `null` to remove an optional param.** `undefined` or `''` warns (`R0122`).
8. **Write route names and paths as string literals in `definePage()`.** Replace constants such as `name: RouteNames.USER` in `name`, `path`, and `alias` (`B0004`, `B0005`, `B0007`, `B0008`). Two other literals are valid: `name: false` for a parent record that must not match alone, and an array of string literals for `alias`. Imported values work in `meta`.
9. **Check router auto imports.** Text search does not find them. The `'vue-router'` preset of `unplugin-auto-import` imports `useLink` from `vue-router`. Replace it with `{ 'vue-router': ['useRoute', 'useRouter', 'onBeforeRouteLeave', 'onBeforeRouteUpdate'], 'vue-router/experimental': ['useLink'] }`. `VueRouterAutoImports` needs no change.
10. **Let the diagnostics guide you.** If this skill does not cover a case, run the app and read the warnings and diagnostics in the browser console, the dev server, and the build output. Each diagnostic gives a `why` and a `fix`: apply the fix. See [references/diagnostics.md](references/diagnostics.md).

## Verification

After each phase, use the scripts and test tools of the project:

1. Start the dev server. For file-based routing, make sure that the plugin writes the route map `.d.ts`. Restart the dev server after you change the plugin options (for example `paramParsers`). If the plugin option `watch` is `false`, or `CI` is set, also restart it after you add, move, or rename pages.
2. Run the type check (`vue-tsc --noEmit` or the project script).
3. Run the tests from the audit ([Lock the current behavior](references/audit.md#6-lock-the-current-behavior)) and the related unit and e2e tests. Tests and stories that create a router change with the app router: see [references/tests.md](references/tests.md).
4. Open the changed routes. Test dynamic params, unknown URLs, redirects, and back/forward. For scroll changes, test capture and restore.
5. Read the browser console and the build output. Fix the warnings and errors that the migration causes. See [references/diagnostics.md](references/diagnostics.md).
