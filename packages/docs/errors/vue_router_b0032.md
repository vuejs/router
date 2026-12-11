---
title: 'VUE_ROUTER_B0032: Conflicting files for the same route'
description: More than one page file resolves to the same route and view.
code: VUE_ROUTER_B0032
level: warn
---

# VUE_ROUTER_B0032: Conflicting files for the same route

Code: `VUE_ROUTER_B0032`
Level: warn

## What this error means

More than one page file resolves to the same route. The generated route only uses one file per view. When the files create different records for the same URL, some records may never be matched. The warning lists the conflicting files and identifies the files that were replaced.

## Why this happens

- `users.vue` and `users/_parent.vue` define the same parent component.
- `index.vue` and `index@default.vue` define the same default view.
- Multiple configured extensions, overlapping routes folders, or a custom `path` function map different files to the same route.
- Two files target the same named view, for example `index@sidebar.vue` and `index/_parent@sidebar.vue`.

## How to fix it

Keep one file per route and view.

For parent components, define either `users.vue` or `users/_parent.vue`, not both. When both exist, `users/_parent.vue` is used. Keep `users/_parent.vue` and remove `users.vue`:

```ini
src/pages/
├── users.vue # [!code --]
└── users/
    ├── _parent.vue # [!code ++]
    ├── index.vue
    └── [id].vue
```

A parent component does not conflict with its own `index.vue` child, so `users.vue` with `users/index.vue` does not cause this warning. But `users/_parent.vue` is the recommended layout, see [Nested Routes](/file-based-routing/file-based-routing#Nested-Routes).

For the default view, keep the plain file name and remove the `@default` suffix:

```ini
src/pages/
├── index.vue
└── index@default.vue # [!code --]
```

If the files must coexist, give them different paths or different named views.

## Additional context

The route tree is built while the files are scanned. Removing the file that won a conflict does not re-add the file that was replaced. Restart the dev server after removing `_parent.vue` or an `@default.vue` file while the other file still exists.

Related: [File Conventions](/file-based-routing/file-based-routing) and [VUE_ROUTER_B0033](/errors/vue_router_b0033).

## Example output

```text
[VUE_ROUTER_B0032] Conflicting files found for route "/users". Another file replaces "users.vue" in the same route, so it is never used.
├▶ fix: Remove "users.vue". Defining both a "_parent" file and a sibling file for the same route is deprecated; keep only the "_parent" file. Removing a file leaves the route tree inconsistent until the dev server restarts.
╰▶ see: https://router.vuejs.org/errors/vue_router_b0032
```
