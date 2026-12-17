# Limitations of the experimental router

These features are missing or work differently. Each item gives a workaround. If no workaround fits the app, stop and tell the user. Before you say that an item is fixed, check the installed version (see [Paths and versions](../SKILL.md#paths-and-versions)).

## Runtime changes to the routes array

`setupLayouts(routes)` (vite-plugin-vue-layouts), `routes.push(...)`, and other functions that change the generated routes do not work: the generated resolver is not an array.

- Layouts: use `users/_parent.vue` with `<RouterView>`, or `(group)/_parent.vue` for a layout without a URL segment.
- Other routes added at runtime: move them to build time. See [Dynamic routing](experimental-router.md#dynamic-routing). A dynamic resolver (`resolver: 'dynamic'`) is the last option: the routes that it adds at runtime have no types.

## `definePage()` meta at build time

`extendRoute()` and `beforeWriteFiles()` see the static values of `definePage()` meta: strings, numbers, booleans, `null`, and arrays and objects of them. Other values, e.g. imported variables or functions, exist only at runtime. If a build-time hook reads one of them (for example to insert child routes), it gets `undefined` and `VUE_ROUTER_B0039` warns. Use a literal value, or keep that `meta` in a `<route>` block or the plugin config. Requires the vue-router version that adds `VUE_ROUTER_B0039`; older versions do not see any `definePage()` meta and do not warn.

## Query key different from the param name

`definePage()` cannot set it: a query param always reads the key with its own name. Rename the param, or keep the key in `route.query`.
