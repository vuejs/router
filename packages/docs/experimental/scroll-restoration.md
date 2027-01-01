# Scroll Restoration

::: warning Experimental
This API is experimental and might have breaking changes. It replaces the deprecated `scrollBehavior` option.
:::

The `ScrollRestoration` + `useScrollRestoration()` plugin saves and restores scroll positions for pages.

With it, you can:

- Save multiple positions from any component
- Use custom capture and restore functions, for example with `scrollIntoView()`
- Control which pages share scroll restoration

[[toc]]

## Setup

Install `ScrollRestoration` before the router. Give it the router and the default `capture` and `restore` functions. These three options are required:

```ts [main.ts]
import { createApp } from 'vue'
import {
  ScrollRestoration,
  SCROLL_RESTORATION_CAPTURE_DEFAULT,
  SCROLL_RESTORATION_RESTORE_DEFAULT,
} from 'vue-router/experimental'
import App from './App.vue'
import { router } from './router'

const app = createApp(App)

app.use(ScrollRestoration, {
  router,
  capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
  // optional, these are the default values
  // key: (to, entry) => entry.key + to.path + to.hash,
  // storageKeyPrefix: 'vue:scroll:',
})
app.use(router)

app.mount('#app')
```

The plugin saves positions in `sessionStorage`, with keys that start with `storageKeyPrefix`. Saved positions stay after a page reload in the same tab.

By default, each history entry has its own saved position, like in browsers. Back, Forward, and reload restore the position of the entry. A link creates a new entry, so it starts at the top or at the hash, even if the page was visited before.

The default `capture` and `restore` functions do these steps:

- Save the window scroll position when you leave a page
- If a position is saved for the key, restore it
- Else, scroll to the element with the id in the hash, if it exists
- Else, scroll to the top of the page. On the first displayed route, keep the current position instead: the document loads at the top, and the user can scroll before the app is mounted

Like native navigations, the scroll to the hash target follows the CSS `scroll-behavior`, `scroll-margin`, and `scroll-padding` properties. The other scrolls are instant, unless the saved position has a `behavior`. Smooth scrolling then only applies to hash links. For other cases, write a [custom restore](#Custom-restore):

```css
html {
  scroll-behavior: smooth;
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
}
```

When a `<RouterLink>` goes to the current location and it has a hash (e.g. a click on `#comments` while already at `#comments`), the restore ignores the saved position and scrolls to the hash again.

The plugin alone does not capture or restore positions. At least one component must call [`useScrollRestoration()`](#useScrollRestoration).

Note that the `key` determines which pages share a saved position. By default, going from `/search?q=shoes` to `/search?q=shoes&p=2` with a link scrolls to the top, because the link creates a new history entry. To keep the position when only the query changes, use a key without the history entry in the search page only. The other pages keep the default behavior:

```ts [pages/Search.vue]
import { useScrollRestoration } from 'vue-router/experimental'

useScrollRestoration({
  key: to => to.path + to.hash,
})
```

Installing the plugin sets `history.scrollRestoration` to `manual`. Setting it to `auto` can conflict with scroll restoration, especially for anchor links. Set it back to `auto` if this is not an issue for you. When it is not `manual`, the default `capture` function saves nothing and lets the browser restore the scroll.

## `useScrollRestoration()` %{#useScrollRestoration}%

`useScrollRestoration()` uses `onRouteRendered()` to restore the scroll after each navigation. Call it in a component inside a `<RouterView>`, like a layout or a page component. The restore then runs when the closest `<RouterView>` shows the new route: after the page mounts or updates, after `<Suspense>` resolves, and after an out-in `<Transition>` enters.

Do not call it in your root `App.vue` or in other components outside of a `<RouterView>`. There, `onRouteRendered()` runs in `router.afterEach()`, before the new route renders, so the restore runs on the old page.

Outside of a `<RouterView>`, `onRouteRendered()` is also not called for the initial navigation if you mount the app after `router.isReady()`, so the scroll is not restored after a page reload. If such a component must restore its position, for example a sidebar with its own scroll container, call the returned `scroll()` once it is mounted:

```vue [components/AppSidebar.vue]
<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useScrollRestoration } from 'vue-router/experimental'

const sidebar = useTemplateRef('sidebar')
const { scroll } = useScrollRestoration({
  key: 'sidebar',
  capture: () => ({ sidebar: { top: sidebar.value?.scrollTop } }),
  restore: saved => {
    sidebar.value?.scrollTo({ top: saved?.sidebar?.top ?? 0 })
  },
})

// the initial navigation finished before this component was created
onMounted(scroll)
</script>

<template>
  <nav ref="sidebar">...</nav>
</template>
```

A component outside of a `<RouterView>` that scrolls with the page cannot know when the new page is rendered. For example, a Nuxt layout is outside of `<NuxtPage>`. Set `manual: true` and call `scroll()` from a hook of your framework that runs after the page renders:

```vue [layouts/dashboard.vue]
<script setup lang="ts">
import { onScopeDispose, useTemplateRef } from 'vue'
import { useScrollRestoration } from 'vue-router/experimental'

const panel = useTemplateRef('panel')
const { scroll } = useScrollRestoration({
  manual: true,
  capture: () => ({ default: { top: panel.value?.scrollTop } }),
  restore: saved => {
    panel.value?.scrollTo({ top: saved?.default?.top ?? 0 })
  },
})

// runs once the page is rendered, also after a reload
onScopeDispose(useNuxtApp().hook('page:loading:end', scroll))
</script>

<template>
  <div ref="panel" class="panel"><slot /></div>
</template>
```

A layout lets you call it once for all of its pages. A page component can call it again to use different options, for example `manual: true` to wait for an animation. When the page component and the layout use the same key, the call of the page component replaces the layout call: only the page component captures and restores the position.

## Migrating from `scrollBehavior` %{#migrating-from-scrollbehavior}%

1. Remove `scrollBehavior` from the router options.
2. Install `ScrollRestoration` before the router, as shown in [Setup](#Setup).
3. Call `useScrollRestoration()` in your layout components. If you have no layouts, call it in each page component that needs to restore its scroll position. Do not call it in your root `App.vue`, see [`useScrollRestoration()`](#useScrollRestoration).
4. Adapt the `capture` and `restore` functions to your needs, especially if you had a custom `scrollBehavior` function that doesn't match the default behavior.

## Restore scroll

Call `useScrollRestoration()` in any page component that needs to restore its scroll position:

```vue [pages/Articles.vue]
<script setup lang="ts">
import { useScrollRestoration } from 'vue-router/experimental'

useScrollRestoration()
</script>
```

By default, the router _captures_ the position **when you leave the page**, and when the browser tab becomes hidden. It _restores_ the position after a navigation, when the page is rendered. It uses `onRouteRendered()` under the hood.

## Capture events

By default, the plugin captures positions after each successful navigation, on `pagehide`, and when the document becomes hidden. Navigation captures use the route you leave. When the browser creates the history entry itself (for example with a native `<a href="#target">` link), it already scrolled, so the plugin captures the new route instead.

Use `setupListeners(capture, signal, router)` to replace all default capture triggers, including navigation. The supplied `capture(route?)` saves all active scroll registrations for the given route. If you omit the route, it uses `router.currentRoute.value`.

For example, capture on scroll:

```ts
app.use(ScrollRestoration, {
  router,
  capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
  setupListeners(capture, signal) {
    window.addEventListener('scroll', () => capture(), { signal })
  },
})
```

Pass `signal` to your listeners so they are removed when the app is unmounted. Wrap DOM callbacks with `() => capture()` so the event is not passed as the route. You can listen to your own event instead, or save the supplied `capture` function and call it manually. To disable all automatic capture, use `setupListeners: () => {}`.

To keep the default events and add your own, call `SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT`:

```ts
import {
  SCROLL_RESTORATION_CAPTURE_DEFAULT,
  SCROLL_RESTORATION_RESTORE_DEFAULT,
  SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT,
  ScrollRestoration,
} from 'vue-router/experimental'

app.use(ScrollRestoration, {
  router,
  capture: SCROLL_RESTORATION_CAPTURE_DEFAULT,
  restore: SCROLL_RESTORATION_RESTORE_DEFAULT,
  setupListeners(capture, signal, router) {
    SCROLL_RESTORATION_SETUP_LISTENERS_DEFAULT(capture, signal, router)
    window.addEventListener('save-scroll', () => capture(), { signal })
  },
})
```

A [`scroll` event cannot be canceled](https://developer.chrome.com/blog/passive-event-listeners), so `passive: true` does not improve scroll performance. Each capture calls all active capture functions and writes to `sessionStorage` synchronously. For frequent events, throttle captures and use the signal to cancel pending work on unmount.

## Multiple positions

In `capture`, use `default` for the main position and add other keys for other scroll containers:

```vue [pages/Docs.vue]
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useScrollRestoration } from 'vue-router/experimental'

const sidebar = useTemplateRef('sidebar')

useScrollRestoration({
  capture: () => ({
    default: { top: window.scrollY },
    sidebar: { top: sidebar.value?.scrollTop },
  }),
  restore: saved => {
    // scroll to top if nothing is saved (new visit)
    window.scrollTo({ top: saved?.default?.top ?? 0 })
    sidebar.value!.scrollTop = saved?.sidebar?.top ?? 0
  },
})
</script>

<template>
  <aside ref="sidebar">...</aside>
  <main>...</main>
</template>
```

`capture()` and `restore()` must be synchronous.

## Custom restore

Inside of a custom restore you can use any method you want to scroll, like `scrollIntoView()` or `scrollTo()`. You can also use a saved offset to scroll a bit above the element.

You can save an element selector and scroll to it with a saved offset:

```vue [pages/Products.vue]
<script setup lang="ts">
import { ref } from 'vue'
import { useScrollRestoration } from 'vue-router/experimental'

const selectedId = ref<string>()

useScrollRestoration({
  capture: () =>
    selectedId.value
      ? {
          default: {
            el: `#${CSS.escape(selectedId.value)}`,
            // here you can add an offset to scroll a bit above the element
            top: 100,
          },
        }
      : null,
  restore: saved => {
    if (!saved?.default?.el) return

    const element = document.querySelector(saved.default.el)
    if (!element) return

    window.scrollTo({
      top:
        element.getBoundingClientRect().top +
        window.scrollY -
        (saved.default.top ?? 0),
    })
  },
})
</script>
```

:::tip

Rely on `scroll-margin` in CSS instead of `el` + `top` to scroll a bit above an element. It is simpler and works with `scrollIntoView()`.

:::

Return `null` from `capture()` to remove the saved entry.

## Navigation type

`restore(saved, context)` receives the context of the navigation:

- `to`: the route that is displayed
- `from`: the previously displayed route. It is `START_LOCATION` for the first displayed route, also when other navigations finish before the app is mounted
- `navigationType`: `traverse` for Back, Forward, and `router.go()`. `push` for all other navigations, including `router.replace()`. These are the names of the [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/NavigateEvent/navigationType)

For example, with a key that is shared between visits, restore the position only on Back and Forward:

```ts
useScrollRestoration({
  key: 'products',
  restore: (saved, context) => {
    if (context.navigationType === 'push') saved = null
    SCROLL_RESTORATION_RESTORE_DEFAULT(saved, context)
  },
})
```

The History API cannot tell how the page was loaded, so the first navigation is always a `push`, even after a reload. After a reload or after a return from another site, `from` is `START_LOCATION` and the history entry usually has a saved position.

## Keys

By default, the key is `entry.key + to.path + to.hash`, where `entry` is the history entry of the route. Each history entry has its own saved position. For example, if the user navigates to `/articles/42#comments`, scrolls down, and then navigates to `/articles/43`, navigating back will restore the previous position. A link to `/articles/42#comments` creates a new entry and scrolls to `#comments`.

Use a key without `entry` to share a position between all visits of a page:

```ts
// same position for all visits of a path and hash
useScrollRestoration({
  key: to => to.path + to.hash,
})

// same position for all visits and hashes of a page
useScrollRestoration({
  key: to => to.path,
})

// same position for different pages
useScrollRestoration({
  key: 'products',
})
```

The History API does not give unique ids to history entries, so `entry.key` is the position of the entry in the history. After Back, a new navigation reuses the position of the entries it removes. If it goes to the same path and hash, it restores their old position. With `createMemoryHistory()`, `entry.key` is an empty string, so all visits of a path and hash share a position.

A nested call with the same key replaces the calls of its parent components, see [`useScrollRestoration()`](#useScrollRestoration). Other components that are active at the same time, like two sibling components, must use different keys, one for each scroll container. With the same key, they all capture and restore, and the last capture replaces the others.

## Manual restore

Set `manual: true` when the content is not ready after navigation, like animations or virtualized lists. Then call `scroll()` when the content is displayed:

```vue [pages/Feed.vue]
<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useScrollRestoration } from 'vue-router/experimental'

const posts = ref<Post[]>([])
const { scroll } = useScrollRestoration({ manual: true })

onMounted(async () => {
  posts.value = await fetchPosts()
  await nextTick()
  scroll()
})
</script>
```

With the default `setupListeners`, the router still captures the position automatically.

[Data loaders](../data-loaders/) that block the navigation do not need `manual`: the page renders with its data, so the restore runs on the complete page. [Lazy loaders](../data-loaders/defining-loaders.md#Non-blocking-loaders-with-lazy) do not block it.

`scroll()` restores the position once. If the user scrolls before the content is ready, `scroll()` moves the page back. If the content is still too short when `scroll()` runs, the page stops before the saved position. To handle these cases, for example to apply the position again while the content grows and to stop on user input, write that logic in a custom `restore`.
