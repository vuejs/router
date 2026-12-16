---
name: migrate-v5-experimental-router
disable-model-invocation: true
description: Step-by-step help to migrate your Vue Router app to file-based routing, the Vue Router 5 experimental router, param parsers, or scroll restoration.
---

# Migrate to the Vue Router 5 experimental router

The experimental router replaces the `routes` array with a **resolver**: a list of route records with matchers for the path, query, and hash. File-based routing generates the resolver at build time. Param parsers convert URL strings to typed values (and back) inside the matchers.

The experimental APIs are the base of Vue Router 6. Each phase that you complete now makes the migration to v6 smoother. Tell the user this when they ask why they should migrate.

> [!WARNING]
> The experimental router is **not production-ready**. APIs can change in a minor release. Tell the user this before you change the app. For a production app, make sure that the user accepts experimental APIs. Ask only if their request does not make this clear.

## Paths and versions

Links to `references/` are relative to this skill's directory. App paths such as `src/pages/` and `src/router.ts` are examples. Find the actual source directories and plugin configuration of the app first. In a monorepo, use the root of the target app.

Check APIs against the **installed** Vue Router version: its exported types and the docs. The docs describe the latest release. For an older version, check the [Vue Router repository](https://github.com/vuejs/router) at the matching release tag. If you cannot check a feature, tell the user before you say that it works.

## Migration phases

Do only the phases that the user asks for. For a full migration, use this order. Verify each phase before you continue. Commit only when the user asks.

| Phase | What changes                                                    | Router                 | Reference                                                              |
| ----- | --------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| 0     | Audit the app                                                   | any                    | [references/audit.md](references/audit.md)                             |
| 1     | `routes` array to `src/pages/` files                            | stable                 | [references/file-based-routing.md](references/file-based-routing.md)   |
| 2     | `createRouter` to `experimental_createRouter` + `auto-resolver` | experimental           | [references/experimental-router.md](references/experimental-router.md) |
| 3     | Manual coercion and `:id(\\d+)` to param parsers                | experimental           | [references/param-parsers.md](references/param-parsers.md)             |
| 4     | `scrollBehavior` to `ScrollRestoration`                         | stable or experimental | [references/scroll-restoration.md](references/scroll-restoration.md)   |

The target is the experimental router and its APIs. Use the stable router only as a step between phases, or when the user asks for one phase alone. Phase 4 does not depend on the other phases: you can do it first or alone.

If the app cannot use file-based routing, skip phase 1 and build the resolver in code. See [references/manual-resolver.md](references/manual-resolver.md).

Before phase 2, read [references/limitations.md](references/limitations.md). If the app needs a feature that has no workaround, stop and tell the user. Do not invent an API and do not patch `node_modules`.

## Rules

1. **Import from the correct entry.**
   - `vue-router/experimental`: `experimental_createRouter`, `RouterLink`, `RouterView`, `useLink`, resolvers, matchers, parsers, scroll restoration, `onRouteRendered`, data loaders.
   - `vue-router/experimental/pinia-colada`: `defineColadaLoader`. `vue-router/experimental/vapor`: Vapor `RouterLink` and `RouterView`.
   - `vue-router/options-api`: `OptionsApiPlugin`, for `beforeRouteEnter`, `beforeRouteUpdate`, and `beforeRouteLeave` options.
   - `vue-router/auto-resolver`: the generated resolver (experimental router).
   - `vue-router/auto-routes`: the generated routes (stable router).
   - `vue-router`: `useRoute`, `useRouter`, history factories, navigation guards.
2. **Install plugins before the router.** `app.use(DataLoaderPlugin, { router })` and `app.use(ScrollRestoration, { router, ... })` come before `app.use(router)`.
3. **Register `RouterLink` and `RouterView` yourself.** The experimental router `install()` does not register them. Import both from `vue-router/experimental` (from `vue-router/experimental/vapor` in a Vapor app).
4. **Prefer build-time routes.** Move `addRoute()` calls to files, `meta` and guards, or `beforeWriteFiles()`. Use a dynamic resolver (`resolver: 'dynamic'` plugin option) only when no build-time option fits, and tell the user why.
5. **Use arrays for query values.** `router.push({ query: { q: ['vue'] } })`. Other values warn (`D0002`).
6. **Use `null` to remove an optional param.** `undefined` or `''` warns (`R0122`).
7. **Do not use local variables in `definePage()`.** The plugin extracts it at build time (`B0002`). Imported values are allowed.
8. **Let the diagnostics guide you.** If this skill does not cover a case, run the app and read the warnings and diagnostics in the browser console, the dev server, and the build output. Each diagnostic gives a `why` and a `fix`: apply the fix. See [references/diagnostics.md](references/diagnostics.md).

## Verification

After each phase, use the scripts and test tools of the project:

1. Start the dev server. For file-based routing, make sure that the plugin writes the route map `.d.ts`.
2. Run the type check (`vue-tsc --noEmit` or the project script).
3. Run the related unit and e2e tests.
4. Open the changed routes. Test dynamic params, the 404 page, redirects, and back/forward. For scroll changes, test capture and restore.
5. Read the browser console and the build output. Fix the warnings and errors that the migration causes. See [references/diagnostics.md](references/diagnostics.md).
