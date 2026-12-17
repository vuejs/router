# Limitations of the experimental router

These features are missing or work differently. Each item gives a workaround. If no workaround fits the app, stop and tell the user. Before you say that an item is fixed, check the installed version (see [Paths and versions](../SKILL.md#paths-and-versions)).

## Runtime changes to the routes array

`setupLayouts(routes)` (vite-plugin-vue-layouts), `routes.push(...)`, and other functions that change the generated routes do not work: the generated resolver is not an array.

- Layouts: use `users/_parent.vue` with `<RouterView>`, or `(group)/_parent.vue` for a layout without a URL segment.
- Other routes added at runtime: move them to build time. See [Dynamic routing](experimental-router.md#dynamic-routing). A dynamic resolver (`resolver: 'dynamic'`) is the last option, only for routes that are not known at build time: it is larger than the generated fixed resolver, and the routes that it adds at runtime have no types.

## `definePage()` meta at build time

`extendRoute()` and `beforeWriteFiles()` see only the literal values of `definePage()` meta (and arrays and objects of literals). For other values, such as imports or functions, they get `undefined` and `B0039` warns. Use a literal, or set that `meta` in a `<route>` block or in `extendRoute()`. Versions without `B0039` (5.7.2 and older) see no `definePage()` meta and do not warn.

## Query key different from the param name

`definePage()` cannot set it: a query param always reads the key with its own name. Rename the param, or keep the key in `route.query`.
