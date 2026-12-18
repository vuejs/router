# Phase 4: Scroll restoration

Goal: replace the deprecated `scrollBehavior` router option with the `ScrollRestoration` plugin and `useScrollRestoration()`. This works with the stable `createRouter()` and with `experimental_createRouter()`.

Skip this phase if the app has no `scrollBehavior`, also when the app saves and restores the scroll itself. `ScrollRestoration` would change the behavior of the app.

Docs: [Scroll restoration](https://router.vuejs.org/experimental/scroll-restoration.md). Read it first.

## 1. Install the plugin

Follow the Setup section of the docs. `router`, `capture`, and `restore` are required: pass `SCROLL_RESTORATION_CAPTURE_DEFAULT` and `SCROLL_RESTORATION_RESTORE_DEFAULT` for the default behavior. Install it before `app.use(router)`.

Then remove `scrollBehavior` from the router options. Nothing warns if both are set, and both run.

## 2. Call `useScrollRestoration()`

The plugin alone does not capture or restore. Call `useScrollRestoration()` in a component **inside** a `<RouterView>`:

- In each layout, or in each page if there are no layouts.
- In the page, not the layout, when the page has a `<Transition>` or async content, so the restore waits for it.
- Not in `App.vue`: there, the restore runs before the new page renders.
- In a component outside a `<RouterView>` (for example a Nuxt layout), use `manual: true` and call `scroll()` after the page renders. See the docs.

Blocking data loaders do not need `manual`. Lazy loaders and content that loads in the component do.

## 3. Translate `scrollBehavior`

By default, each history entry has its own position. Back, forward, and reload restore it. A link opens a new entry: it scrolls to the hash, or to the top.

| Old `scrollBehavior`                                      | New setup                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `savedPosition \|\| { top: 0 }`                           | defaults                                                                           |
| `if (to.hash) return { el: to.hash }`                     | defaults                                                                           |
| `{ el: to.hash, behavior: 'smooth' }`                     | custom `restore`, see below                                                        |
| `{ el: to.hash, top: 80 }` (fixed header)                 | CSS `scroll-margin-top: 80px`                                                      |
| a promise that waits before it returns a position         | `useScrollRestoration({ manual: true })`, then `scroll()`                          |
| `if (to.path === from.path) return false` (query changed) | custom `restore` in that page, see below                                           |
| scroll a container, not the window                        | custom `capture` and `restore` with a named entry (Multiple positions in the docs) |
| `return false` for some pages                             | `useScrollRestoration({ manual: true })` in those pages, and never call `scroll()` |

Keep the position when only the query changes (the page keeps the default key per history entry):

```ts
useScrollRestoration({
  restore: (saved, context) => {
    if (context.from.path === context.to.path) return
    SCROLL_RESTORATION_RESTORE_DEFAULT(saved, context)
  },
})
```

Do not use a `key` such as `to.path + to.hash`: all visits to the page then share one position, and a new visit opens at the old position.

Smooth scroll to the hash:

```ts
app.use(ScrollRestoration, {
  router,
  capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  restore: (saved, context) =>
    SCROLL_RESTORATION_RESTORE_DEFAULT(
      saved ??
        (context.to.hash
          ? { default: { el: context.to.hash, behavior: 'smooth' } }
          : null),
      context
    ),
})
```

## 4. Check phase 4

- Scroll down, open another page, go back: the position is restored.
- Open a link with a hash: the page scrolls to the element.
- Open a new page: it starts at the top.
- No `R0040` to `R0044` in the console.
