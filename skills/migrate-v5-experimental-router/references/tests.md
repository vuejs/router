# Tests and stories

Unit tests and stories often create their own router. They fail only when you change the router of the app, so find them in the audit and fix them in the same phase.

## Phase 1: the Vitest config

A test that imports `vue-router/auto-routes` or `vue-router/auto-resolver`, or a page with `definePage()`, needs the `VueRouter()` plugin in the Vitest config too. Give it the same options as the Vite config. If Vitest runs from another directory (for example `projects` in a monorepo), set `root` ([file-based-routing.md](file-based-routing.md#1-set-up-the-plugin)).

## Phase 2: test routers

- **Prefer the generated resolver.** `experimental_createRouter({ history: createMemoryHistory(), resolver })` with the resolver from `vue-router/auto-resolver` tests the real routes, names, and params. Use it for tests of resolution, links, and navigation.
- **A small resolver for a component test.** Replace `createRouter({ routes })` with `createDynamicResolver([...])` from `vue-router/experimental`. Records use `components: { default: X }` and an absolute `path` string. Use the **real route names** if the component navigates with named locations.
- **Query params in a test record.** A string `path` declares only path params. If the component reads a query param from `route.params`, add a query matcher to the record: `query: [new MatcherPatternQueryParam('page', 'page', 'value')]` (param name, query key, `'value'` or `'array'`). Without it, the param is missing and nothing warns.
- **Global components.** Register `RouterLink` and `RouterView` from `vue-router/experimental` in `global.components` of the mount options or the test setup.
- **Stories.** Apply the same changes to the Storybook decorators that create a router or stub `RouterLink`.
