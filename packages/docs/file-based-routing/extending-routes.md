# Extending Routes

## Extending routes in config

You can extend the routes at build time with the `extendRoute` or the `beforeWriteFiles` options. Both can return a Promise:

```ts
import VueRouter from 'vue-router/vite'
import path from 'node:path'

VueRouter({
  extendRoute(route) {
    if (route.name === '/[name]') {
      route.addAlias('/hello-vite-:name')
    }
  },

  beforeWriteFiles(root) {
    root.insertRoute(
      '/from-root',
      path.join(__dirname, './src/pages/index.vue')
    )
  },
})
```

Routes modified this way will be reflected in the generated `typed-router.d.ts` file.

There are two ways to add routes to a route node:

- `insertRoute(path, filePath)` adds **one** child route from a URL path, e.g. `users/:id`. It never creates parent routes: `insertRoute('/admin/dashboard', file)` adds a single `/admin/dashboard` route. Pass `null` as `filePath` to add a pass-through route without a component, then add its children to it.
- `insertFile(routePath, filePath)` adds a file like a page of the [routes folder](./file-based-routing#Routes-folder-structure). `routePath` is relative to the node, without the extension, e.g. `admin/[id]`. It creates the missing parent routes as pass-through routes and parses `[id]`, `(group)`, named views and dot nesting like page files.

Use the method that matches the format of the path you have:

```ts
beforeWriteFiles(root) {
  // URL path: one route /admin/:id
  root.insertRoute('/admin/:id', '/app/modules/admin/[id].vue')
}
```

```ts
beforeWriteFiles(root) {
  // File path: /admin (pass-through) > /admin/:id
  root.insertFile('admin/[id]', '/app/modules/admin/[id].vue')
}
```

Do not call both with equivalent paths in different formats, like `/admin/:id` and `admin/[id]`: they create separate route records.

`beforeWriteFiles()` runs each time the routes are written. Inserting the same path again replaces its default component and keeps its children, which makes the callback idempotent. Inserted routes cannot use `definePage()` and are not watched.

`addParams(params)` declares [param parsers](../experimental/param-parsers.md), query params and hash params, like `definePage({ params })`. It merges path and query params by name, so it does not remove the params of the file or of `definePage()`. `query.$parsers` replaces the [query parsers](../experimental/param-parsers.md#Query-parsers) of the route. A route has only one hash param, so `hash` replaces the hash param of the route. Default values must be JSON serializable because they are inlined into the generated code:

```ts
extendRoute(route) {
  if (route.name === '/search') {
    route.addParams({ query: { page: { parser: 'int', default: 1 } } })
  }
}
```

`props` passes the params as props to all the views of a route (`true`) or no props (`false`). It takes precedence over `props` in `definePage()` and in `<route>` blocks. Read it to get the `props` of each view, e.g. `{ default: true }`:

```ts
extendRoute(route) {
  if (route.fullPath.startsWith('/users')) {
    route.props = true
  }
}
```

`meta` contains the `meta` of the `<route>` blocks and the static values of the `meta` in [`definePage()`](#definePage-), so a build-time hook can read it, e.g. to insert child routes. `addToMeta(meta)` deeply merges into it, and setting `meta` replaces it:

```ts
extendRoute(route) {
  const { stacks } = route.meta
  if (Array.isArray(stacks) && route.component) {
    for (const path of stacks) route.insert(path, route.component)
  }
  route.addToMeta({ requiresAuth: true })
}
```

`beforeWriteFiles()` also exposes pass-through route nodes created by folders that only contain child routes. This lets you [configure a parent route without adding a component](./file-based-routing#Configuring-parent-routes-without-a-component), including [route groups](./file-based-routing#Adding-options-to-a-route-group).

## In-Component Routing

It's possible to override the route configuration directly in the page component file. These changes are picked up by the plugin and reflected in the generated `typed-router.d.ts` file.

### `definePage()`

You can modify and extend any page component with the `definePage()` macro. This is useful for adding meta information, or modifying the route object. It's globally available in Vue components but you can import it from `vue-router` if needed.

```vue{2-7}
<script setup lang="ts">
definePage({
  alias: ['/n/:name'],
  meta: {
    requiresAuth: true,
  },
})
</script>

<template>
  <!-- ... -->
</template>
```

If you are using ESLint, you will need [to declare it as a global variable](./eslint#definePage-).

The static values of `meta` are read at build time like a `<route>` block: strings, numbers, booleans, `null`, and arrays and objects of them. `extendRoute()` and `beforeWriteFiles()` can read them in [`route.meta`](#Extending-routes-in-config). Other values, e.g. an imported variable or a function, only exist at runtime: they are missing from `route.meta`, and reading them at build time warns (`VUE_ROUTER_B0039`). With a spread (`...`) in `meta`, no value is read at build time.

The `meta` of a route merges in this order, the last one wins: `<route>` block, `definePage()`, then `extendRoute()` and `beforeWriteFiles()`. Values set by `extendRoute()` or `beforeWriteFiles()` are merged after the runtime `definePage()` meta, so they always win, even when the page defines them with an imported value or a spread. This merge is shallow: an edited key replaces the value from `definePage()`. Replacing `meta` with `route.meta = {}` discards the `definePage()` meta. A computed key inside `meta`, e.g. `meta: { [KEY]: true }`, cannot be known at build time, so it only applies at runtime.

`definePage()` only accepts statically analyzable top-level keys. A spread (`...`) or a computed key that is not a string literal is ignored with `VUE_ROUTER_B0040`: an unknown key could provide any route property, including `meta`. Use explicit properties instead. A literal computed key, e.g. `['meta']`, is read like its static counterpart.

::: danger

You cannot use variables in `definePage()` as its passed parameter gets extracted at build time and is removed from `<script setup>`. Similar to other macros like `definePageMeta()` in Nuxt.

For similar reasons, `beforeEnter` guards are **not supported** in `definePage()`. Their function nature make them look like they can access outside variable when they can't. **Use a [global navigation guard](../guide/advanced/navigation-guards.md#Global-Before-Guards)** with [route meta fields](../guide/advanced/meta.md) instead, **or add the guard at runtime (see [Extending routes at runtime](#Extending-routes-at-runtime) below)**.

:::

### SFC `<route>` custom block

The `<route>` custom block is a way to extend existing routes. It can be used to add new `meta` fields, override the `path`, the `name`, or anything else in a route. **It has to be added to a `.vue` component inside of the [routes folder](./file-based-routing#Routes-folder-structure)**. It is similar to [the same feature in vite-plugin-pages](https://github.com/hannoeru/vite-plugin-pages#sfc-custom-block-for-route-data) to facilitate migration.

```vue
<route lang="json">
{
  "name": "name-override",
  "meta": {
    "requiresAuth": false
  }
}
</route>
```

Note you can specify the language to use with `<route lang="yaml">`. By default, the language is JSON5 (more flexible version of JSON) but yaml and JSON are also supported.

## Extending routes at runtime

As an escape-hatch, it's possible to extend the routes **at runtime** by simply changing or cloning the `routes` array before passing it to `createRouter()`. Since these changes are made at runtime, they are not reflected in the generated `typed-router.d.ts` file.

```js{4-9}
import { createWebHistory, createRouter } from 'vue-router'
import { routes } from 'vue-router/auto-routes'

for (const route of routes) {
  if (route.name === '/admin') {
    route.meta ??= {}
    route.meta.requiresAuth = true
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes,
})
```

::: warning
Routes added at runtime [require special handling for HMR](./hmr#Runtime-routes).
:::

As this plugin evolves, this should be used less and less and only become necessary in specific scenarios.

One example of this is using [vite-plugin-vue-layouts](https://github.com/JohnCampionJr/vite-plugin-vue-layouts) which can only be used this way:

```ts
import { createRouter } from 'vue-router'
import { routes } from 'vue-router/auto-routes'
import { setupLayouts } from 'virtual:generated-layouts'

const router = createRouter({
  // ...
  routes: setupLayouts(routes),
})
```

Another one is adding _redirect_ records to the router:

```ts
import { routes } from 'vue-router/auto-routes'

routes.push({
  path: '/path-to-redirect',
  redirect: '/redirected-path',
})

routes.push({
  path: '/path-to-redirect/:id',
  redirect: to => `/redirected-path/${to.params.id}`,
})
```

One benefit of adding redirects at runtime only is that they are not reflected in the generated `typed-router.d.ts` and won't appear in autocompletion but will still work as expected when the user enters the URL or clicks on a link.

## Building a route tree from known files

A framework that scans and watches the page files itself can build the route tree with `createRouteTree()` from `vue-router/unplugin`. The tree uses the same conventions as the plugin, without its file system scan:

```ts
import { createRouteTree } from 'vue-router/unplugin'

const tree = createRouteTree({
  caseSensitive: true,
  pathParser: { dotNesting: false },
})

// route path relative to the pages folder, without the extension
const node = tree.insert('users/[id=int]', '/app/pages/users/[id=int].vue')
node.fullPath // '/users/:id'
node.components // { default: '/app/pages/users/[id=int].vue' }

tree.insert('index@aside', '/app/pages/index@aside.vue')

// removes the node if it has no files and no children left
tree.removeChild('/app/pages/index@aside.vue')

// before a full rescan
tree.clear()
```

- `insert(routePath, filePath)` takes the path of the file relative to its pages folder, without the extension. Remove other suffixes, e.g. `.client`, before you insert the file. When files of different folders create the same route, insert only the one to use.
- `getRouteName`, `pathParser`, `caseSensitive` and `trailingSlash` are the same as the plugin options.

### Reading `definePage()`

[`definePage()`](#definePage-) is read at build time. `extractDefinePageInfo()` reads its `name`, `path`, `alias`, `params`, a literal `props` (`true` or `false`) and the static values of `meta` from the source of a page file, and `setCustomRouteBlock()` puts them on the node of the file. Call both again when the file changes:

```ts
import { extractDefinePageInfo } from 'vue-router/unplugin'

const filePath = '/app/pages/users/[id=int].vue'
const node = tree.insert('users/[id=int]', filePath)
const info = extractDefinePageInfo(await readFile(filePath, 'utf8'), filePath)
// `undefined` (no `definePage()` or a parse error) removes the previous info of the file
node.setCustomRouteBlock(filePath, info)
```

`extractDefinePageInfo(code, filename)` does not read the file and does not run the code. It warns about values it cannot read and ignores them, and throws a `SyntaxError` if the argument of `definePage()` is not an object literal. It returns `undefined` if the file has no `definePage()` call or if it cannot parse the file. Only a parse error warns (`VUE_ROUTER_B0003`). `info.hasRemainingProperties` is `true` when `definePage()` has other properties, e.g. a `meta` value that is not static or a `props` function. These only exist at runtime and are not part of the info. `info.runtimeMetaKeys` lists the `meta` keys whose values only exist at runtime.

`node.props` gives the `props` of each view, e.g. `{ default: true }`, to put in the [`props` of the record](../experimental/router-resolver.md#Passing-params-as-props). The `props` of a view comes from its file: `definePage()` or a `<route>` block. A [`props` set in `extendRoute()`](#Extending-routes-in-config) applies to all the views and takes precedence.

The page component must not keep the `definePage()` call. With `props: true`, it must also declare the params as props, or Vue passes them as attrs. `transformPageComponent()` does both in a transform that runs before Vue compiles the file:

```ts
import { transformPageComponent } from 'vue-router/unplugin'

const plugin = {
  name: 'define-page',
  enforce: 'pre',
  transform(code, id) {
    if (tree.getChild(id)) {
      return transformPageComponent(code, id, {
        routeProps: tree.getPropParamNames(id),
      })
    }
  },
}
```

`tree.getPropParamNames(filePath)` returns the names of the params of the routes that render the file and of their children. It returns `[]` if the view of the file does not have `props: true`. Params of other files change these names, e.g. a new child page `users/[id]/[tab].vue`. Compare them before and after each change, and reload the pages whose names changed.

`transformPageComponent(code, filename, options)` returns `{ code, map }`, or `undefined` if there is nothing to change or if it cannot parse the file. A parse error warns (`VUE_ROUTER_B0001`) and leaves the code unchanged, so `undefined` does not mean that the call was removed. It removes the whole call, including the properties that only exist at runtime. It adds `routeProps` to `defineProps()`, even if the file has no `definePage()` call, and does not change a runtime declaration like `defineProps(['id'])`. `sourcemap: false` skips the sourcemap (`map` is `null`).

### Generating the resolver

`generateResolverModule()` returns the code of the module that the plugin generates for `vue-router/auto-resolver`. Write it to a virtual module and import it in your app:

```ts
import { generateResolverModule } from 'vue-router/unplugin'

const code = generateResolverModule(tree, {
  resolver: 'dynamic',
  paramParsers,
  // the code of a view component, `undefined` imports the file with `importMode`
  pageComponent: (filePath, viewName, node) => undefined,
})
```

The module exports `resolver`, to pass to `createRouter()` of `vue-router/experimental`, and `handleHotUpdate(router, callback?)`, which replaces the resolver of the router when the module changes in development. It uses the edits done with [`EditableTreeNode`](#Extending-routes-in-config) and the `caseSensitive` and `trailingSlash` options of the tree. `resolver: 'dynamic'` (default `'fixed'`) creates a resolver that accepts routes at runtime with `addRoute()`, and the module keeps the routes added to its `resolver` on hot updates. For `paramParsers`, see [Custom param parsers](#Custom-param-parsers).

A `resolver` exported by the module is shared by every app that imports it. To create one resolver for each app, e.g. for each request in SSR, pass its records to a new resolver: `createDynamicResolver(resolver.getRoutes(), { caseSensitive, trailingSlash })`. The new resolver shares the route records, e.g. the leave guards of the components, with the exported `resolver`. Routes added to it are not kept on hot updates: add them again in the [callback of `handleHotUpdate()`](./hmr#Runtime-routes).

### Compiling the matchers

To write the records yourself instead, each matchable node gives the `path`, `query` and `hash` matchers of a record for `createFixedResolver()`:

```ts
import {
  compileHashMatcher,
  compileQueryMatcher,
  compileTreeNodeMatcher,
} from 'vue-router/unplugin'

for (const node of tree.getChildrenDeepSorted()) {
  if (node.isMatchable()) {
    const { code, imports, params, score } = compileTreeNodeMatcher(node)
    // undefined when the node has no query params or hash param
    const query = compileQueryMatcher(node)
    const hash = compileHashMatcher(node)
  }
}
```

- `compileTreeNodeMatcher(node)` compiles the path of a node, like `compileFilePathMatcher()`. It uses the `caseSensitive` and `trailingSlash` options of the tree and keeps the native param parsers of the file names, e.g. `[id=int]`.
- `compileQueryMatcher(node)` and `compileHashMatcher(node)` compile the query params and query parsers, and the hash param of a node, e.g. declared with `addParams()` or `definePage()`. They only include the params of the node: the resolver merges the params of the parent records. `default` values are copied as source code: `addParams()` serializes JSON values into code, so defaults cannot refer to bindings of the page file.
- `imports` of each result lists the names to import from `vue-router/experimental`.

### Custom param parsers

[Custom param parsers](../experimental/param-parsers.md) need a registry: a `Map` from the name of the parser, e.g. `date` in `[when=date]`, to the file that exports `parser`. The name is the file name without the extension. The framework scans and watches the parser files itself:

```ts
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import {
  isQueryParserSource,
  isRawParamParserSource,
  type ParamParserRegistry,
} from 'vue-router/unplugin'

const paramParsers: ParamParserRegistry = new Map()
for (const filePath of ['/app/params/date.ts']) {
  const source = await readFile(filePath, 'utf8')
  paramParsers.set(basename(filePath, extname(filePath)), {
    filePath,
    isRaw: isRawParamParserSource(source, filePath),
    isQuery: isQueryParserSource(source, filePath),
  })
}
```

`isRawParamParserSource(source, filename)` returns `true` when the `parser` export uses `defineParamParserRaw()`, and `isQueryParserSource(source, filename)` when it uses `defineQueryParser()`. They do not read the file. A registry entry replaces a native parser with the same name, e.g. `int`.

Pass the registry to the compile functions. The compiled code refers to each custom parser with a variable, and `paramParsers` of each result lists the parsers it uses. Collect them to declare the variables once, before the matchers:

```ts
import { generateParamParserDeclarations } from 'vue-router/unplugin'

const usedParsers: string[] = []
for (const node of tree.getChildrenDeepSorted()) {
  if (node.isMatchable()) {
    const path = compileTreeNodeMatcher(node, { paramParsers })
    const query = compileQueryMatcher(node, { paramParsers })
    const hash = compileHashMatcher(node, { paramParsers })
    usedParsers.push(
      ...path.paramParsers,
      ...(query?.paramParsers ?? []),
      ...(hash?.paramParsers ?? [])
    )
  }
}

const { imports, code } = generateParamParserDeclarations(
  paramParsers,
  usedParsers
)
```

`generateParamParserDeclarations()` returns the imports as data (`{ from, name, as }`) to write in your own format, and the code that declares the variables. It ignores names that are not in the registry.

### Route types

`generateRouteTypes()` returns the content of `typed-router.d.ts` and does not write it:

```ts
import { generateRouteTypes } from 'vue-router/unplugin'

const dts = generateRouteTypes(tree, {
  root: '/app',
  dtsDir: '/app/.types',
  paramParsers,
})
```

- `root` is the base of the file paths read by the `sfc-typed-router` Volar plugin.
- `dtsDir` is the folder of the `.d.ts` file.
- `resolver: 'dynamic'` adds the types of the dynamic resolver.
- Always pass `paramParsers`, even an empty `Map`: without it, the types ignore parsers, query params and hash params, e.g. `[id=int]` is a `string`.
