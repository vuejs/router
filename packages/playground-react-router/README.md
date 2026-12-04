# React playground for the experimental router

Uses `vue-router/experimental` (from the source in `../router/src`) with React.
The React bindings are in [`src/router-react`](./src/router-react):

- `RouterProvider`: provides the router and starts the initial navigation (replaces `app.use(router)`)
- `RouterView`, `RouterLink`, `useLink()`
- `useRouter()`, `useRoute()`
- `useBeforeRouteLeave()`, `useBeforeRouteUpdate()`
- `defineRouteComponent()`, `lazy()`: the router calls any route component without `displayName` as a lazy loader, so plain function components must be marked

The router still needs `vue` at runtime (reactivity for `currentRoute`).

```sh
pnpm -C packages/playground-react-router dev
```
