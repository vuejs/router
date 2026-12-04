# React playground for the experimental router

Uses `vue-router/experimental` (from the source in `../router/src`) with React.

- Routes come from the files in `src/pages`, with the `vue-router/vite` plugin. `definePage()` works in `.tsx` pages.
- The generated types (`src/route-map.d.ts`) type `useRoute('name')`, `router.push()`, and `RouterLink`.
- The React bindings are in [`src/router-react`](./src/router-react):
  - `RouterProvider`: provides the router and starts the initial navigation (replaces `app.use(router)`)
  - `RouterView`, `RouterLink`, `useLink()`
  - `useRouter()`, `useRoute()`
  - `useBeforeRouteLeave()`, `useBeforeRouteUpdate()`
  - `defineRouteComponent()`: the router calls any route component without `displayName` as a lazy loader. A small plugin in `vite.config.ts` marks the lazy pages of the generated resolver.

The router still needs `vue` at runtime (reactivity for `currentRoute`).

The Vite plugin comes from the built package: build the router first.

```sh
pnpm -C packages/router build
pnpm -C packages/playground-react-router dev
```
