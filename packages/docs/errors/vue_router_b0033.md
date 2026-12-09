---
title: 'VUE_ROUTER_B0033: Deprecated @default view suffix'
description: A page file explicitly targets the default view with @default.
code: VUE_ROUTER_B0033
level: deprecation
---

# VUE_ROUTER_B0033: Deprecated @default view suffix

Code: `VUE_ROUTER_B0033`
Level: deprecation

## What this error means

A page file explicitly uses `@default` to target the default view. The default view is already implied by the file name, so the suffix is redundant and deprecated.

## Why this happens

- A file is named `index@default.vue`, `users@default.vue`, or `users/_parent@default.vue`.
- A project is migrating from explicit view names to the plain file names.

## How to fix it

Remove `@default` from the file name.

```text
src/pages/
├── index@default.vue  # before
└── index.vue          # after
```

If both files exist, keep `index.vue` and delete `index@default.vue`:

```text
src/pages/
├── index.vue          # keep
└── index@default.vue  # remove
```

## Additional context

The `@` suffix is still supported for actual named views, for example `index@sidebar.vue`.

Related: [VUE_ROUTER_B0032](/errors/vue_router_b0032) and [File Conventions](/file-based-routing/file-based-routing).
