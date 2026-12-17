# Query Parsing

::: warning Experimental
This page describes the [Experimental Router](./router-resolver.md). The behavior may change.
:::

The experimental router always parses the query into a flat object. Every present key has an array value, and a missing key is `undefined`. See [Query values are arrays](./router-resolver.md#Query-values-are-arrays).

`parseQuery` and `stringifyQuery` are not options of `experimental_createRouter()`. The resolver must own query parsing because declared query params take part in matching, and a whole-query codec can produce values that query matchers cannot read.

[[toc]]

## File-based routing

Declare the query params a page reads with `definePage()`. They are typed and participate in matching:

```vue
<script setup lang="ts">
definePage({
  params: {
    query: {
      // ?page=2
      page: 'int',
      // ?tag=a&tag=b
      tag: { format: 'array' },
      // ?q=vue
      q: 'string',
    },
  },
})
</script>
```

The params of a parent record apply to its children. To share query params across a group of pages, declare them in the group's `_parent.vue`:

```vue
<!-- src/pages/(root)/_parent.vue -->
<script setup lang="ts">
import { RouterView } from 'vue-router/experimental'

definePage({
  params: {
    query: {
      page: 'int',
    },
  },
})
</script>

<template>
  <RouterView />
</template>
```

If you need a nested object, for example with [`qs`](https://github.com/ljharb/qs), parse the flat query yourself. There is no build-time hook to attach a custom whole-query matcher to generated routes:

```ts
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import qs from 'qs'

function toSearch(
  query: Record<string, string | string[] | null | undefined>
): string {
  const search = new URLSearchParams()
  for (const key in query) {
    const value = query[key]
    const values = Array.isArray(value) ? value : value == null ? [] : [value]
    for (const item of values) search.append(key, item)
  }
  return search.toString()
}

const route = useRoute()
const query = computed(() => qs.parse(toSearch(route.query)))
```

`route.query` stays flat and keeps the original keys. `query.value` is the parsed nested object.

## Migrating from `parseQuery`

The stable router accepts `parseQuery` and `stringifyQuery`. The experimental router does not:

```ts
// Stable router
createRouter({
  history,
  routes,
  parseQuery: qs.parse,
  stringifyQuery: qs.stringify,
})

// Experimental router: no query codec options
experimental_createRouter({
  history,
  resolver,
})
```

Replace reads of a custom parsed query with one of the options above. A query param declared in `definePage()` gives you a typed value in `route.params`; an undeclared key stays in `route.query` as an array.

## Migrating from `stringifyQuery`

There is no replacement. The experimental router always serializes queries with the built-in format:

- Every value is written as a separate entry: `{ tag: ['a', 'b'] }` gives `?tag=a&tag=b`.
- Spaces are written as `+`, like `URLSearchParams`.
- The router does not preserve a custom format for `fullPath` or `href`.

Use a typed query param if you need to control how a value is read. The URL format itself is fixed.

## Manual resolvers

Without file-based routing, you can attach a whole-query matcher to a group record. The group is the parent of every record that should share it. These matchers run at runtime, and their params are not added to generated route types.

```ts
import qs from 'qs'
import type { MatcherPatternQuery } from 'vue-router/experimental'

function toSearch(
  query: Record<string, string | string[] | null | undefined>
): string {
  const search = new URLSearchParams()
  for (const key in query) {
    const value = query[key]
    const values = Array.isArray(value) ? value : value == null ? [] : [value]
    for (const item of values) search.append(key, item)
  }
  return search.toString()
}

export const qsQuery: MatcherPatternQuery<{ $query: qs.ParsedQs }> = {
  match(query) {
    return { $query: qs.parse(toSearch(query)) }
  },
  build({ $query }) {
    if ($query == null) return {}

    const query: Record<string, string[]> = {}
    const search = new URLSearchParams(
      qs.stringify($query, { arrayFormat: 'repeat' })
    )
    for (const [key, value] of search) {
      ;(query[key] ??= []).push(value)
    }
    return query
  },
}
```

With a fixed resolver:

```ts
import {
  createFixedResolver,
  normalizeRouteRecord,
} from 'vue-router/experimental'

const root = normalizeRouteRecord({ query: [qsQuery] })

const resolver = createFixedResolver([
  normalizeRouteRecord({
    name: 'home',
    path: '/',
    components: { default: Home },
    parent: root,
  }),
  // ...
])
```

With a dynamic resolver:

```ts
import {
  createDynamicResolver,
  normalizeRouteRecord,
} from 'vue-router/experimental'

const resolver = createDynamicResolver()
const root = normalizeRouteRecord({ query: [qsQuery] })

resolver.addRoute({
  name: 'home',
  path: '/',
  components: { default: Home },
  parent: root,
})
```

The group matcher runs before the query params of the matched record. If both define the same param, the record's value wins. `$query` is added to `route.params`; it does not replace `route.query`.
