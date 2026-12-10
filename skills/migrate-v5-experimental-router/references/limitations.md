# Limitations of the experimental router

These features are missing or work differently. Each item gives a workaround. If no workaround fits the app, stop and tell the user. Before you say that an item is fixed, check the installed version (see [Paths and versions](../SKILL.md#paths-and-versions)).

## Runtime changes to the routes array

`setupLayouts(routes)` (vite-plugin-vue-layouts), `routes.push(...)`, and other functions that change the generated routes do not work: the generated resolver is not an array.

- Layouts: use `users.vue` with `<RouterView>`, or `(group)/_parent.vue` for a layout without a URL segment.
- Other routes added at runtime: move them to build time. See [Dynamic routing](experimental-router.md#dynamic-routing). A dynamic resolver is the last option: it has no types, and HMR from `vue-router/auto-resolver` removes its added routes.

## `parseQuery`

Ignored. `route.query` values are always `(string | null)[]`. Use query params with parsers in `definePage()` ([param-parsers.md](param-parsers.md)).

## `<route>` block `props` and `redirect`

The resolver ignores them. Use `definePage({ props, redirect })`.

## Other gaps

- `definePage()` cannot set a query key that differs from the param name.
- Standard Schema parsers are one-way and synchronous only.
- Route HMR works only with Vite.
