# Replace `beforeRouteEnter`

`beforeRouteEnter` is an Options API guard. The experimental router runs it only with `OptionsApiPlugin`, and the plugin is a step, not the target. There is no `onBeforeRouteEnter()`: the guard runs before the component exists, so no `setup()` can register it.

The guard runs **before the page is created**: after its lazy chunk loads, but before `setup()`, before the first render, and before the URL changes. It can redirect or cancel, and the user never sees the page. Keep this order:

- Move the body of the guard to code that also runs before the page is created: a data loader or a global guard. Do not move it to `setup()`: there, the page renders first and the URL is already changed. A check in `setup()` shows the page for a moment, then redirects.
- Move only the `next(vm => ...)` callback into the component. It already ran after the page mounted.

Find what each guard does, then use the replacement in the table. One guard can do more than one thing: split it. Search `<script setup>` files too: `defineOptions({ beforeRouteEnter })` and mixins also define it.

| The guard                                                             | Replacement                                                      |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| fetches data and waits for it before the page shows                   | [a data loader](#data-loader)                                    |
| fetches data, but the page can show a loading state                   | [a lazy loader or a fetch in `setup()`](#fetch-after-navigation) |
| redirects or cancels because of the fetched data (404, 403)           | [a data loader with `reroute()`](#data-loader)                   |
| redirects or cancels without component data (auth, feature flags)     | [`meta` and a global guard](#meta-and-a-global-guard)            |
| calls `next(vm => ...)` for a side effect (focus, track, read `from`) | [`onRouteRendered()`](#side-effects-on-the-instance)             |

## Compare the replacements

| Replacement           | Runs before the page is created | Blocks the navigation | Redirects or cancels            | Reads `from`     | Runs again on param change | Status       |
| --------------------- | ------------------------------- | --------------------- | ------------------------------- | ---------------- | -------------------------- | ------------ |
| `OptionsApiPlugin`    | yes                             | yes                   | yes                             | yes              | no                         | step only    |
| data loader           | yes                             | yes                   | yes, `reroute()`                | no               | yes                        | experimental |
| `meta` + global guard | yes                             | yes                   | yes                             | yes              | yes                        | stable       |
| lazy loader           | starts before, ends after       | no                    | no                              | only in `lazy()` | yes                        | experimental |
| fetch in `setup()`    | no                              | no                    | only after it, with `replace()` | no               | with a `watch()`           | stable       |
| `onRouteRendered()`   | no, after it renders            | no                    | no                              | yes              | yes                        | experimental |

- Only a data loader and a global guard keep the order of `beforeRouteEnter`. A data loader also keeps the code in the page file and runs after the lazy chunk loads, like the guard. `router.beforeEach()` runs before the chunk loads, `router.beforeResolve()` after it.
- A data loader replaces the pair of `beforeRouteEnter` and `beforeRouteUpdate`: it runs again when the page is reused with new params. It ignores the results of a canceled navigation and updates the data of all loaders of the page together.
- A global guard that fetches data and puts it in a store also blocks the navigation. But you must write the cancellation, the cache, and the loading state. Use it only if the user does not accept data loaders.
- Data loaders and `onRouteRendered()` also work with the stable router. You can migrate the guards before phase 2.

Do not use these replacements:

- An async `setup()` in `<Suspense>`: the URL changes before the data loads, errors do not cancel the navigation, and the page does not fetch again when it is reused.
- A custom component option that a global `beforeResolve()` guard reads from `to.matched`: this rewrites `beforeRouteEnter` without types. Data loaders already do it.
- `beforeEnter` in `definePage()`: it warns `D0001` with the experimental router.
- `history.state.back`: the router owns the shape of `history.state`.

## Data loader

Docs: [Data Loaders](https://router.vuejs.org/data-loaders/), [Navigation aware](https://router.vuejs.org/data-loaders/navigation-aware.md), [Error handling](https://router.vuejs.org/data-loaders/error-handling.md).

Install `DataLoaderPlugin` before the router ([rule 2](../SKILL.md#rules)). Export the loader from the page. The router connects it to the page only when the page is lazy loaded (the default `importMode: 'async'` of file-based routing). For a page that is not lazy loaded, add the loader to `meta.loaders`.

Before:

```vue
<script>
export default {
  data: () => ({ post: null, error: null }),
  async beforeRouteEnter(to, from, next) {
    try {
      const post = await getPost(to.params.id)
      next(vm => (vm.post = post))
    } catch (err) {
      if (err.status === 404) return next({ name: 'not-found' })
      next(vm => (vm.error = err))
    }
  },
  beforeRouteUpdate(to) {
    return getPost(to.params.id).then(post => (this.post = post))
  },
}
</script>
```

After:

```vue
<script lang="ts">
import { defineBasicLoader, reroute } from 'vue-router/experimental'

export const usePost = defineBasicLoader(
  '/posts/[id]',
  async to => {
    try {
      return await getPost(to.params.id)
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        reroute({ name: 'not-found' })
      }
      throw err
    }
  },
  { errors: [ApiError] }
)
</script>

<script setup lang="ts">
const { data: post, error } = usePost()
</script>
```

- `reroute()` replaces `next(location)` and `next(false)`. It throws: code after it does not run.
- A thrown error cancels the navigation and goes to `router.onError()`. To show the error in the page, as `next(vm => vm.setError(err))` did, list in `errors` every error class that the old guard showed. Other errors still cancel the navigation. `errors: () => true` shows all of them. The error is then in `error`.
- Get stores and injections before the first `await` in the loader.
- If the app uses Pinia Colada, use `defineColadaLoader()` from `vue-router/experimental/pinia-colada`. It caches the data.

## Fetch after navigation

If the guard only waits for data that the page can load later, do not block the navigation. The page is then created before the data is ready: do this only if no redirect or cancel depends on the data.

- **Lazy loader:** add `{ lazy: true }` to the loader. The page shows at once. Show `isLoading`. Errors go to `error` and do not cancel the navigation.
- **Fetch in `setup()`:** `watch(() => route.params.id, load, { immediate: true })`, or `useQuery()` from Pinia Colada. Use it when the data is not for this route, or when the user does not accept data loaders.

This changes the UX: the old page no longer stays on the screen while the data loads. Tell the user.

## `meta` and a global guard

If the guard does not use component data, move the check to the page `meta` and one global guard. This is the same fix as [`beforeEnter`](experimental-router.md#beforeenter):

```ts
// pages/admin.vue
definePage({ meta: { requiresAuth: true } })

// router.ts
router.beforeEach(to => {
  if (to.meta.requiresAuth && !isLoggedIn()) return '/login'
})
```

A mixin with `beforeRouteEnter` that many pages share becomes one global guard and a `meta` key on each page.

## Side effects on the instance

`next(vm => ...)` runs a callback after the page mounts. Only this callback moves into the component: keep the rest of the guard in a loader or a global guard. Do the callback in `setup()`:

- To read `from` or to run after the page shows, use `onRouteRendered()` from `vue-router/experimental`. It runs after the page mounts, when `<KeepAlive>` activates it, and on each later navigation that the view shows (params, query, hash). To run only on entry, return early when `from.name === to.name`.

  ```ts
  onRouteRendered((to, from) => {
    if (from.name === to.name) return
    track('enter', from.fullPath)
  })
  ```

  When a layout mounts with the page (for example from a page outside the layout), `from` is `START_LOCATION`. To read the real `from`, use `router.afterEach()`.

- To run once when the page shows, without `from`, use `onMounted()`. If the page is in `<KeepAlive>`, use only `onActivated()`: it also runs on the first mount.
- To set data from the route, read `useRoute()` in `setup()`: `next(vm => (vm.tab = to.query.tab))` becomes a `computed()`.

## Check the migration

- No `beforeRouteEnter` is left, also in mixins and `defineOptions()`. If no `beforeRoute*` option is left, remove `OptionsApiPlugin`.
- Open each changed page from another page, then change its params. The data updates both times.
- Test the redirect and error cases: unknown id, no permission, network error.
