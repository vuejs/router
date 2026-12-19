# Phase 3: Param parsers

Goal: move the URL state (path, query, and hash params) into typed values, then simplify the code that reads and writes it. A parser converts a URL string to any value (`get`) and back (`set`): a number, a `Date`, an enum, a list, or an object. This phase requires the experimental router (phase 2).

Docs: [Custom param parsers](https://router.vuejs.org/experimental/param-parsers.md). Use it for the parser APIs and all the `definePage()` options.

## Why parsers

Tell the user these benefits when they ask why they should do this phase:

- **One place for parsing.** The matcher parses each param one time. Components, guards, props, and data loaders get the same typed value. You can remove the `Number()` calls, the casts, and the helpers that each consumer repeats.
- **Values that are not strings.** `get` can return any value, and `set` converts it back to the URL. Navigate with the value: `push({ params: { from: new Date() } })`. Only the parser knows the URL format.
- **Validation in the matcher.** An invalid path param does not match, and the next route (for example the 404) shows. No guard is necessary. An invalid query param uses its `default`.
- **Types from start to end.** The route map types the params for reads, navigation, and props. The type check finds the code that uses the old shape.
- **Typed query and hash.** Declared query and hash params are in `route.params` with the path params. A write to one of them keeps the other params.

These benefits make the refactors in [section 5](#5-refactor-the-url-state-code) possible. They are the result that the user gets from this phase: do not stop after the parsers are declared.

## 1. Enable parsers

```ts
VueRouter({
  experimental: {
    paramParsers: true, // same as { dir: 'src/params' }
  },
})
```

Without this option, the route map has only path params, as strings. Query params, hash params, and parser types are missing.

## 2. Replace path param coercion

Set path param parsers in `definePage()`, not in the file name (`[id=int].vue`). The file and the route name (`/users/[id]`) then do not change: the `push({ name })` calls stay the same, git keeps the file history, and a change of parser changes only one line.

```vue
<!-- src/pages/users/[id].vue -->
<script setup lang="ts">
definePage({ params: { path: { id: 'int' } } })
</script>
```

| Before                                         | After                                                       |
| ---------------------------------------------- | ----------------------------------------------------------- |
| `:id(\\d+)` + `Number(route.params.id)`        | `id: 'int'`, `route.params.id` is a number                  |
| a custom regexp that the parser does not cover | `id: { parser: 'int', re: /\d{1,6}/ }`                      |
| a regexp that matches `/`, such as `:rest(.+)` | a splat param with a parser, `rest: 'nonempty'` (see below) |
| `beforeEach` guard that rejects bad values     | parser `get` that calls `miss()`                            |
| `new Date(route.params.date)` in the component | `src/params/date.ts` + `date: 'date'`                       |

Navigate with typed values: `router.push({ name: '/users/[id]', params: { id: 42 } })`.

`params.path` changes only the params of the page segment (its file name, or its `path` override). Declare a param of a folder, such as `tab` in `settings/[[tab]]/index.vue`, in the parent component of that folder (`B0041`): `settings/[[tab]]/_parent.vue`, or `settings/[[tab]].vue` if it exists. Do not add a `_parent.vue` next to `settings/[[tab]].vue`: it replaces that component (`B0032`). If there is no parent component, create `_parent.vue` with a `<RouterView>`.

A splat param (`[...rest].vue`) ignores `re` (`B0023`) and matches an empty value. A non-splat param with `re: /.+/` matches `/`, but `set` encodes it: links change from `/a/b` to `/a%2Fb`. To keep `/` and reject an empty value, use a splat param with a parser:

```ts
// src/params/nonempty.ts, used in [...rest].vue as rest: 'nonempty'
import { defineParamParser, miss } from 'vue-router/experimental'

export const parser = defineParamParser<string>({
  get: value => value || miss(),
  set: value => value,
})
```

## 3. Migrate query reads

Do this for each query key that the audit found:

1. **Find the page that owns the key.** Declare the param in the `definePage()` of that page. If several child pages use the key, declare it in the parent (`users.vue` or `_parent.vue`): child routes inherit the query params of their parents.
2. **Pick the options from the old code.**

   | Old code                                       | `definePage({ params: { query: { ... } } })`                                                                                                  |
   | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
   | `Number(route.query.page) \|\| 1`              | `page: { parser: 'int', default: 1 }`                                                                                                         |
   | `route.query.q as string`                      | `q: {}`                                                                                                                                       |
   | `[].concat(route.query.tag ?? [])`             | `tag: { format: 'array' }`                                                                                                                    |
   | a guard that redirects when the key is missing | `token: {}` (optional) and keep the guard. `required: true` rejects the match before guards run: the guard never runs and the 404 page shows. |
   | parsing with a library (dates, enums, JSON)    | a custom parser in `src/params/`                                                                                                              |

3. **Change the reads** from `route.query.page` to `route.params.page`, and remove the casts and coercion.
4. **Change the writes.** A relative location keeps the current params, and a param overrides its key: `push({ query: { page: ['2'] } })` keeps the old page and warns `R0123`. Use params instead:

   ```ts
   router.push({ params: { page: 2 } }) // keeps the other params and query keys
   router.push({ params: { page: undefined } }) // removes ?page, the default applies
   ```

   With `<RouterLink>`, use `:to="{ params: { page: 2 } }"`, or a named location with all the required params.

Keys that need no parsing can stay in `route.query`. Read them with `String(route.query.q ?? '')`.

## 4. Use the typed params

The route map types the params of each route, path, query, and hash params together. Use these types and remove the old casts. The type check then shows the code to fix.

- **In a page component:** `useRoute()` with no argument. The `sfc-typed-router` Volar plugin types it for that file, also in `_parent.vue` and named views. Do not pass a route name.
- **In any other file:** the plugin stores file info only for page components, so `useRoute()` is typed with all routes. In a component that one route renders, `useRoute('/search')` narrows the type to that route and its children. It does not check the route at runtime: use it only when that route renders the component. For a composable that several routes use, give a union of names: `useRoute<'/a' | '/b'>()`. Each of these routes must declare the params that the composable reads. It does not check the route at runtime either, and the type check does not see a new route that uses the composable: add its name to the union.
- **As props:** `definePage({ props: true })` passes the params as props and adds them to the `defineProps()` type. Prefer this for components that are also used outside the router.
- **In navigation:** `router.push()` and `<RouterLink :to>` with a `name` check the params against the route map: `{ name: '/users/[id]', params: { id: 42 } }`.
- **In guards:** `to.name` narrows `to.params`: `if (to.name === '/users/[id]') to.params.id // number`.
- **Typed `useRouter()`:** keep the `TypesConfig.Router` augmentation from phase 2.

## 5. Refactor the URL state code

Use the URL state items from the audit. Show the user the list of refactors before you change the code.

### Keep the URL format

Bookmarks, shared links, search engines, and analytics use the current URLs. A parser changes how the code reads the URL, not the URL. Write `set` so that it gives the same URL as the old code.

Run the link tests from the audit ([Lock the current behavior](audit.md#6-lock-the-current-behavior)) after each refactor. When you replace URL strings built by hand with named locations, the router encoding replaces the old one, with no warning. For example, a non-splat param encodes `/` as `%2F`, and the query keeps `[` and `]` that `encodeURIComponent()` encoded. See [URL encoding](https://router.vuejs.org/experimental/encoding.md).

To change the URL format (for example `?tags=a,b` to `?tags=a&tags=b`), ask the user first. Then make `get` accept the old and the new format, and make `set` write only the new format. Old links continue to work, and the app creates only new links. Use `defineParamParserRaw()` when `get` must read more than one input shape.

### Refactors

| Before                                                             | After                                                                                     |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| the same helper in many pages, e.g. `parseDate(route.query.from)`  | one parser in `src/params/`, used by all the pages                                        |
| `['asc', 'desc'].includes(route.query.sort)`                       | an enum parser that calls `miss()` (example below). The type is `'asc' \| 'desc'`         |
| `route.query.tags.split(',')` and `tags.join(',')`                 | a custom parser that returns an array and keeps the comma format                          |
| `JSON.parse(route.query.filters)` in a `try`/`catch`               | a custom parser that returns the object. `set` uses `JSON.stringify()`                    |
| several related keys read together, e.g. `useFilters(route.query)` | a query parser in `params.query.$parsers` (example below)                                 |
| `route.hash.slice(1)`, or a tab name in the hash                   | a hash param, or a hash parser that returns an object for more than one value             |
| a `ref()` and a `watch()` that sync with `route.query`             | a writable `computed()` on `route.params` (example below)                                 |
| `useRouteQuery()` or `useRouteParams()` from `@vueuse/router`      | a writable `computed()`. On a migrated key, they write `query`: the param keeps its value |
| ``router.push(`/users/${id}?tab=${tab}`)``                         | `router.push({ name: '/users/[id]', params: { id, tab } })`                               |
| `props: route => ({ id: Number(route.params.id) })`                | `definePage({ props: true })`                                                             |
| `if (!isValid(to.params.id)) return '/404'` in a guard             | a parser `get` that calls `miss()`                                                        |

A query parser reads the whole query and adds several params. `set` must return `undefined` for a key to remove it: other keys keep their current value.

```ts
// src/params/filters.ts
import { defineQueryParser } from 'vue-router/experimental'

export const parser = defineQueryParser({
  get: query => ({ color: query.color?.[0], sizes: query.size ?? [] }),
  set: ({ color, sizes }: { color?: string; sizes?: string[] }) => ({
    color,
    size: sizes,
  }),
})
```

```ts
// in the page or its _parent.vue
definePage({ params: { query: { $parsers: ['filters'], page: 'int' } } })
```

A query parser behaves like a required param: `miss()`, any error, or `null` in `get` skips the route and, in a `_parent.vue`, all its child pages. Return fallback values for invalid input instead. With a Standard Schema as `get`, use `.catch()` on each field. Do not give the same param name in a parent and in a child page.

Use a query parser only in `$parsers`. As the parser of a path, query, or hash param, its name is a missing parser (`VUE_ROUTER_B0019`), and a native parser with the same name still applies. In `$parsers`, a name that is not a query parser, native names included, is also a missing parser: the route matches without it.

An enum parser:

```ts
// src/params/sort.ts
import { defineParamParser, miss } from 'vue-router/experimental'

export const parser = defineParamParser<'asc' | 'desc'>({
  get: value => (value === 'asc' || value === 'desc' ? value : miss()),
  set: value => value,
})
```

A writable `computed()` replaces the sync code. Use it with `v-model`:

```ts
// src/pages/search.vue
const route = useRoute()
const router = useRouter()

const sort = computed({
  get: () => route.params.sort,
  set: sort => router.replace({ params: { sort } }),
})
```

### What stays out of parsers

`get` runs each time the router matches or resolves a location, also for each `<RouterLink>`. Keep it synchronous, fast, and without side effects. Do not fetch data or read stores in a parser: load the entity in a data loader or in the page, from the typed param.

## 6. Pitfalls

- A query param uses the **last** value by default. Use `format: 'array'` for all values.
- A key without a value (`?active`) is the same as an empty value (`?active=`). The built-in parsers reject it: with `bool`, `?active` gives `undefined`. Add `default: false`, or write a custom parser that accepts `''`.
- An invalid query value does not prevent the match: the param uses its `default`, or has no value. Use `required: true` (and remove `default`) to reject the route instead.
- A path param that fails `get` does not match: the next route (for example the 404) can match.
- Call `miss()` in `get` for invalid values. Other errors warn `R0126` in dev. An optional query or hash param ignores the error and has no value, with no warning.
- Define a custom parser in `src/params/<name>.ts` with a named `parser` export. Do not re-export it (`B0018`).
- A Standard Schema (Zod, Valibot) parser converts back with `String(value)`. Use it only when this gives the original URL value. Else, use `defineParamParser()` with a `set`.
- Test custom parsers in `src/params/*.spec.ts`. The plugin does not scan these files.

## 7. Check phase 3

- The route map `.d.ts` has typed params, and the type check passes without casts on `route.params`.
- No `route.query` reads remain for the migrated keys, and no `R0123` in the console.
- No `B0018`, `B0019`, or `B0024` in the build output.
- An invalid value (`/users/abc` for `id: 'int'`) shows the 404 page.
- The old manual coercion and validation guards are removed.
- No parsing helpers, `JSON.parse()`, `.split()`, or sync `watch()` on the migrated params remain in components and guards.
- The links that the app creates give the same URLs as before, except the format changes that the user accepted.
