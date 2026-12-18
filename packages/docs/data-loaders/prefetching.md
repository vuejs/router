# Prefetching with a query cache

If your app already uses a query library like [Pinia Colada](https://pinia-colada.esm.dev) or [TanStack Query](https://tanstack.com/query/latest/docs/framework/vue/overview), a [basic loader](./basic/) can **prefetch** the data of a page into the query cache. The loader puts the data in the cache before the navigation ends, and the page reads it with `useQuery()`. The page component exports the loader but does not call it.

This gives you the benefits of data loaders (the navigation waits for the data, errors can abort it, loaders run in parallel) and keeps the query library as the only source of data in your components.

## How it works

1. Define the query options once, in a file that the loader and the component can both import.
2. In the loader, give the options to the query cache. The cache returns the data if it is fresh and fetches it if not. If the fetch fails, the loader throws, which [aborts the navigation](./defining-loaders.md#Errors) like any other loader error.
3. In the component, call `useQuery()` with the same options. The data is already in the cache, so the first render has it and shows no loading state.

## Pinia Colada

Define the query options with [`defineQueryOptions()`](https://pinia-colada.esm.dev/advanced/reusable-queries.html):

```ts
// src/queries/users.ts
import { defineQueryOptions } from '@pinia/colada'
import { getUserById } from '../api'

export const userQuery = defineQueryOptions((id: string) => ({
  key: ['users', id],
  query: ({ signal }) => getUserById(id, { signal }),
  staleTime: 10_000,
}))
```

In the loader, `queryCache.ensure()` creates the cache entry and `queryCache.refresh()` fetches it only if it is stale:

```vue twoslash
<script lang="ts">
import { defineBasicLoader } from 'vue-router/experimental'
import { useQueryCache } from '@pinia/colada'
import { userQuery } from '@/queries/users'

export const useUserPrefetch = defineBasicLoader('/users/[id]', to => {
  const queryCache = useQueryCache()
  return queryCache.refresh(queryCache.ensure(userQuery(to.params.id)))
})
</script>

<script lang="ts" setup>
// @page: src/pages/users/[id].vue
import { useQuery } from '@pinia/colada'

const route = useRoute()
const { data: user, error } = useQuery(() => userQuery(route.params.id))
</script>
```

Like [any global property](./defining-loaders.md#Global-Properties), call `useQueryCache()` before any `await` in the loader.

### Infinite queries

Infinite queries work the same way. Define them with [`defineInfiniteQueryOptions()`](https://pinia-colada.esm.dev/guide/infinite-queries.html) and the loader prefetches the first page:

```ts
// src/queries/issues.ts
import { defineInfiniteQueryOptions } from '@pinia/colada'
import { getIssues } from '../api'

export const issuesQuery = defineInfiniteQueryOptions((projectId: string) => ({
  key: ['projects', projectId, 'issues'],
  query: ({ pageParam, signal }) =>
    getIssues(projectId, { cursor: pageParam, signal }),
  initialPageParam: 0,
  getNextPageParam: lastPage => lastPage.nextCursor,
  staleTime: 10_000,
}))
```

<!-- `@noErrors`: Pinia Colada cannot infer the infinite query pages type here. -->

```vue twoslash
// @noErrors
<script lang="ts">
import { defineBasicLoader } from 'vue-router/experimental'
import { useQueryCache } from '@pinia/colada'
import { issuesQuery } from '@/queries/issues'

export const useIssuesPrefetch = defineBasicLoader(
  '/[projectId]/issues',
  to => {
    const queryCache = useQueryCache()
    return queryCache.refresh(
      queryCache.ensure(issuesQuery(to.params.projectId))
    )
  }
)
</script>

<script lang="ts" setup>
// @page: src/pages/[projectId]/issues.vue
import { useInfiniteQuery } from '@pinia/colada'

const route = useRoute()
const { data, loadNextPage, hasNextPage } = useInfiniteQuery(() =>
  issuesQuery(route.params.projectId)
)
</script>

<template>
  <template v-for="page in data?.pages">
    <IssueItem v-for="issue in page.issues" :key="issue.id" :issue />
  </template>
  <button v-if="hasNextPage" @click="loadNextPage()">Load more</button>
</template>
```

## TanStack Query

With TanStack Query, define the options with `queryOptions()` and use `queryClient.query()` in the loader. Like `refresh()` in Pinia Colada, it returns the cached data if it is fresh and throws if the fetch fails:

```ts
// src/queries/users.ts
import { queryOptions } from '@tanstack/vue-query'
import { getUserById } from '../api'

export const userQuery = (id: string) =>
  queryOptions({
    queryKey: ['users', id],
    queryFn: ({ signal }) => getUserById(id, { signal }),
    staleTime: 10_000,
  })
```

<!-- `@noErrors`: @tanstack/vue-query is not installed for the docs. -->

```vue twoslash
// @noErrors
<script lang="ts">
import { defineBasicLoader } from 'vue-router/experimental'
import { useQueryClient } from '@tanstack/vue-query'
import { userQuery } from '@/queries/users'

export const useUserPrefetch = defineBasicLoader('/users/[id]', to => {
  const queryClient = useQueryClient()
  return queryClient.query(userQuery(to.params.id))
})
</script>

<script lang="ts" setup>
// @page: src/pages/users/[id].vue
import { useQuery } from '@tanstack/vue-query'

const route = useRoute()
const { data: user, error } = useQuery(() => userQuery(route.params.id))
</script>
```

For infinite queries, define the options with `infiniteQueryOptions()`, use `queryClient.infiniteQuery()` in the loader and `useInfiniteQuery()` in the component.

::: tip
`queryClient.query()` and `queryClient.infiniteQuery()` replace `fetchQuery()`, `prefetchQuery()` and `ensureQueryData()` (and their infinite versions), which are deprecated in TanStack Query v5 and removed in v6.
:::

::: warning
The default `staleTime` of TanStack Query is `0`. With it, the loader fetches on every navigation and `useQuery()` fetches the same data again when the component mounts. Set a `staleTime` that is longer than the time between the loader and the mount of the page.
:::

## Differences with `defineColadaLoader()`

A prefetching loader only fills the cache. The [Colada loader](./colada/) binds the query to the route and does more:

- **The query is defined twice.** The loader and the component must give the same parameters to the query options: one reads them from `to`, the other from `useRoute()`. With `defineColadaLoader()`, the component calls the loader and the loader is the only place that reads the route.
- **The component can fetch again on mount.** `useQuery()` refetches stale data when the component mounts. If the data becomes stale before the page mounts, it is fetched twice. The Colada loader turns off `refetchOnMount` because the navigation already refreshed the data.
- **Hydrated data can be fetched again.** With SSR, follow the SSR guide of your query library. You do not need the `key` option of the basic loader because the data is in the cache. On the client, the first navigation fetches hydrated data again if it is stale. The Colada loader uses hydrated data as is the first time it runs.

Other features work the same way because they come from the query cache: invalidation, optimistic updates, automatic refetches like on window focus, and garbage collection. The component uses `useQuery()`, so the query is active and the cache keeps it up to date.

## Which library to choose

Both libraries work with a basic loader. We recommend [Pinia Colada](https://pinia-colada.esm.dev): it is made for Vue, it is lighter and faster, and you can extend it with plugins. With Pinia Colada, you can also use [`defineColadaLoader()`](./colada/) and stop defining the query twice.
