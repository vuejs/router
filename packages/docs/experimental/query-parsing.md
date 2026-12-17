# Custom Query Parsing

::: warning Experimental
This page describes the [Experimental Router](./router-resolver.md). The behavior may change.
:::

The stable router accepts `parseQuery` and `stringifyQuery`. The experimental router does not:

```ts
// Stable router
createRouter({
  history,
  routes,
  parseQuery: myParseQuery,
  stringifyQuery: myStringifyQuery,
})

// Experimental router: no query codec options
experimental_createRouter({
  history,
  resolver,
})
```

The resolver owns query parsing because declared query params take part in matching, and a whole-query codec can produce values that query matchers cannot read. The router always parses the query into a flat object where every present key has an array value. See [Query values are arrays](./router-resolver.md#Query-values-are-arrays).

[[toc]]

## Migrating from `parseQuery`

Declare the query params a page reads with [query params](./param-parsers.md#Query-params). They are typed, participate in matching, and are available in `route.params`. An undeclared key stays in `route.query` as an array.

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

## Migrating from `stringifyQuery`

There is no replacement. The experimental router always serializes queries with the built-in format:

- Every value is written as a separate entry: `{ tag: ['a', 'b'] }` gives `?tag=a&tag=b`.
- Spaces are written as `+`, like `URLSearchParams`.
- The router does not preserve a custom format for `fullPath` or `href`.

## Example: nested query objects

::: warning Not recommended
Declare each query param individually instead. Individual params are typed, take part in matching, and give readable URLs. A nested query object has none of these benefits. Use this example only if you must keep an existing URL format.
:::

This example parses the flat query with [`qs`](https://github.com/ljharb/qs):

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

`route.query` stays flat and keeps the original keys. There is no build-time hook to attach a whole-query matcher to generated routes.

### With a manual resolver

Without file-based routing, you can also attach a whole-query matcher to a group record. The group is the parent of every record that should share it. These matchers run at runtime, and their params are not added to generated route types. This example reuses `toSearch()` from above:

```ts
import qs from 'qs'
import type { MatcherPatternQuery } from 'vue-router/experimental'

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

Set the group as the `parent` of the records, with `createFixedResolver()` or `createDynamicResolver()`:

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

The group matcher runs before the query params of the matched record. If both define the same param, the record's value wins. `$query` is added to `route.params`; it does not replace `route.query`.
