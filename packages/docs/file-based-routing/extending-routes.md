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
    root.insert('/from-root', path.join(__dirname, './src/pages/index.vue'))
  },
})
```

Routes modified this way will be reflected in the generated `typed-router.d.ts` file.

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
import { compileTreeNodeMatcher, createRouteTree } from 'vue-router/unplugin'

const tree = createRouteTree({
  // from the highest to the lowest priority
  roots: ['/app/pages', '/layer/pages'],
  // `about.client.vue` creates the `/about` route with the `client` mode
  modes: ['client', 'server'],
  extensions: ['.vue'],
})

tree.addFile('/layer/pages/about.vue')
// shadows the file of the layer
const file = tree.addFile('/app/pages/about.client.vue')!
file.mode // 'client'
file.node.fullPath // '/about'
file.node.components // { default: '/app/pages/about.client.vue' }

// the file of the layer is active again
tree.removeFile('/app/pages/about.client.vue')

for (const node of tree.root.getChildrenDeep()) {
  if (node.isMatchable()) {
    const { code, imports, params, score } = compileTreeNodeMatcher(node)
  }
}
```

- `roots` are the folders of the files, from the highest to the lowest priority. A file shadows the files of lower priority roots that render the same view of the same route. `tree.getNodeFiles(node)` returns all the files of a node, with `active: false` for the shadowed ones.
- `modes` are suffixes between the file name and the extension. They are removed from the route path and kept in `file.mode`. Files with different modes do not shadow each other.
- `getRouteName`, `pathParser`, `caseSensitive` and `trailingSlash` are the same as the plugin options.
- `compileTreeNodeMatcher(node)` compiles the path of a node into the code of a path matcher for `createFixedResolver()`, like `compileFilePathMatcher()`. It keeps the native param parsers of the file names, e.g. `[id=int]`.
