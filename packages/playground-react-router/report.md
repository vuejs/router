# Report: React with the experimental router

Goal: use `vue-router/experimental` with React, build the React parts in this package, and change vue-router as little as possible.

Result: it works with **zero changes to vue-router**. The router core, the resolver, `definePage()`, the file-based routing plugin, the generated types, and resolver HMR are all reused. Only the rendering layer is new (`src/router-react`, about 330 lines).

## What is in this package

- `src/router-react`: React bindings
  - `RouterProvider`: provides the router and starts the initial navigation. It replaces `app.use(router)`.
  - `useRouter()`, `useRoute(name?)`: `useRoute()` uses `useSyncExternalStore()` with a sync `watch()` on `router.currentRoute`. The optional name narrows the type, like `useRoute()` in vue-router.
  - `RouterView`: renders `matched[depth]`, skips records without components, and supports `props` (`true`, object, function).
  - `RouterLink`, `useLink()`: they copy the active and exact-active logic of the experimental `useLink()`.
  - `useBeforeRouteLeave()`, `useBeforeRouteUpdate()`: they add guards to `leaveGuards` and `updateGuards` of the record of the closest `RouterView`.
  - `defineRouteComponent()`: sets `displayName` (see below).
- `src/pages`: file-based routes with `definePage()` in `.tsx` files.
- `vite.config.ts`: the `vue-router/vite` plugin with `extensions: ['.tsx']` and `experimental.paramParsers`, plus a small plugin that marks lazy pages.

Tested in the browser: links and active classes, nested views, layouts, `int` path params passed as props, query params with parsers and defaults, back navigation, global `beforeEach()` redirect, leave guard (confirm), update guard, catch-all 404, lazy pages, and resolver HMR after a `definePage()` edit (page state kept). Type-check, `vite build`, and oxlint pass.

## Friction in vue-router

These are the points where vue-router does not fit React. All have workarounds in this package.

### 1. React function components are called as lazy loaders

`isRouteComponent()` (`src/utils/index.ts`) treats a function as a component only if it has `displayName`, `props`, or `__vccOpts`. Otherwise the router calls it as a loader. A React function component is a plain function, so the router calls it with no arguments, outside of React.

This applies to every entering record on each navigation. A lazy page that was loaded once is stored as `record.components[name] = mod.default`, and on the next visit the router calls it again.

Workaround: `defineRouteComponent()` sets `displayName`. For file-based routes, the plugin in `vite.config.ts` rewrites `() => import(x)` in the generated `vue-router/auto-resolver` to `() => import(x).then(_markRouteComponent)`. Pages stay plain `export default function`, and Fast Refresh is not affected. The plugin is a regex on generated code, so it depends on the codegen format.

Possible fix in vue-router: an option to tell route components from loaders (e.g. `isRouteComponent` in the router options), or mark the generated loaders.

### 2. No public way to start without a Vue app

`router.install(app)` starts the initial navigation, provides injections, and connects devtools. It needs a Vue `App`. `RouterProvider` calls `router.push(router.options.history.location)` itself; the first navigation then calls `setupListeners()`. React StrictMode runs effects twice, so `RouterProvider` starts each router only once (`WeakSet`).

Missing because of this: devtools, and the reset that `install()` does when the last app unmounts.

Possible fix: a public `start()` / `stop()` on the router, used by `install()`.

### 3. `vue` is still a runtime dependency

`currentRoute` is a `shallowRef`, and the router uses `nextTick()` (scroll) and `warn()`. The package depends on `vue`. Only `@vue/reactivity` and `nextTick` are needed in practice.

### 4. Types: param parsers break the generic params types

With typed routes and param parsers, params are no longer strings (`int` gives `number`, `bool` gives `boolean`, optional query params can be `undefined`). The generic types still use string params:

```ts
// src/types/index.ts
type RouteParamsGeneric = Record<string, RouteParamValue | RouteParamValue[]> // string | string[]
type RouteParamsRawGeneric = Record<string, RouteParamValueRaw | ...>         // no boolean
```

When TypeScript checks the vue-router source together with the generated `RouteNamedMap`, there are 38 errors, for example:

```
../router/src/experimental/router.ts(373,5): error TS2344: Type 'RouteLocationForRecordName<Name>' does not satisfy the constraint 'RouteLocationNormalizedLoadedGeneric'.
  Type 'RouteLocationNormalizedLoadedTyped<RouteNamedMap, "search">' is not assignable to type 'RouteLocationNormalizedLoadedGeneric'.
    Types of property 'params' are incompatible.
      Type '{ haha: boolean | undefined; page: number; q: string; }' is not assignable to type 'RouteParamsGeneric'.
```

Other places: `experimental/router.ts:497` (`RouteMap` constraint in `resolve()`), `typed-routes/route-location.ts` (10), `router.ts` (9), `RouterLink.ts` (7), `experimental/scroll-restoration.ts` (5), `location.ts`, `experimental/runtime.ts`, and a location that becomes `never` at `experimental/router.ts:723`.

Users do not see these errors because they use the built `.d.ts` with `skipLibCheck`. This package does the same (no `paths` mapping to the source in `tsconfig.json`). `playground-file-based` has the same problem but hides it the same way. The mismatch still reaches user code: helpers typed with `RouteParamsGeneric` reject typed params, so `RouterLink.tsx` uses `Record<string, unknown>`.

To reproduce: add `paths` for `vue-router` and `vue-router/experimental` to `../router/src` in `tsconfig.json`, include `../router/src/global.d.ts`, and run `tsc --noEmit`.

Possible fix: widen the generic params types, or the constraints that use them, to accept parser output. A type test in `test-dts` with a `number` and a `boolean` param should come first.

### 5. Casts on `EXPERIMENTAL_Router` methods

`resolve()`, `push()`, and `replace()` have `@ts-expect-error FIXME` in `experimental/router.ts`. The adapter has three `as any` casts there. Typed `router.push({ name, params })` in pages works without casts.

## Reuse of the file-based routing

`definePage()` and the codegen work with `.tsx` files without changes:

- `getCodeAst()` in `src/unplugin/core/definePage.ts` parses `[jt]sx?` files with Babel and reads top-level `definePage()` calls. That fits React (module scope).
- The generated resolver only imports from `vue-router/experimental`.
- Static properties (`name`, `params`) are inlined. `meta` and `props` come from `page.tsx?definePage` modules.
- `handleHotUpdate()` calls `router._hmrReplaceResolver()`. No Vue app is needed.
- The generated `route-map.d.ts` augments `vue-router`, so it types `RouterLink`, `router.push()`, and `useRoute('name')` in React too.

Not reusable or not applicable:

- Per-file typed `useRoute()` (`_RouteFileInfoMap`) comes from the Volar plugins. React needs an explicit route name.
- `<route>` custom blocks are SFC only. `definePage()` replaces them.
- Data loaders (`defineBasicLoader`, `defineColadaLoader`) use `inject()`, component instances, and `DataLoaderPlugin` with an app. The navigation guard part could be shared after a refactor. The `useX()` side needs a React version (Suspense or `use()`). This is the largest missing piece.

Setup notes:

- The Vite plugin comes from the built package: run `pnpm -C packages/router build` first. The runtime comes from the source through aliases.
- Aliases must be exact (`/^vue-router$/`). A string alias `vue-router` also matches `vue-router/auto-resolver` and breaks the virtual module.

## Re-renders

`useRoute()` re-renders the component on every navigation: the snapshot is the whole route, and each navigation sets a new object. `RouterView` also calls `useRoute()`, so the subtree under the top `RouterView` re-renders too.

React has no fine-grained tracking. The tools are selectors (external store, compare before re-render) and memoization (`React.memo`, React Compiler). TanStack Router uses selectors on its store (`useRouterState({ select })`, `useParams({ select })`, `useSearch({ select })`), structural sharing to keep unchanged objects stable, and memoized `Outlet` / `Match` components that select only their own match.

The React Compiler is not enabled here (`@vitejs/plugin-react` v6 supports `react({ compiler: true })` with `oxc-transform-react`). It would not stop `useRoute()` re-renders. It would only stop re-renders from going down to children whose inputs did not change.

Steps for this package (no vue-router changes):

1. `useRoute(selector, isEqual?)` with `useSyncExternalStoreWithSelector`.
2. Equality for object selectors (shallow or `isSameRouteLocationParams`), or structural sharing in the adapter. The router creates new `params` and `query` objects on each navigation.
3. `RouterView` that selects only `matched[depth]` and its props, and renders through a memoized component.
4. Optional shortcut hooks: `useParams()`, `useQuery()`.

## Next steps

1. Selector-based `useRoute()` and memoized `RouterView`, with a re-render count per navigation.
2. A `test-dts` case for parser params and the generic params types (friction 4).
3. Decide if vue-router should get an option for route component detection (friction 1) and a public start / stop (friction 2).
4. Explore a React version of data loaders.
