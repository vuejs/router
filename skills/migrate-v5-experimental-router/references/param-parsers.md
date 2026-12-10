# Phase 3: Param parsers

Goal: parse params in the matchers, not in components or guards. A parser converts a URL string to a typed value (`get`) and back (`set`). This phase requires the experimental router (phase 2).

Docs: [Custom param parsers](https://router.vuejs.org/experimental/param-parsers.md). It describes the built-in parsers (`int`, `bool`, `string`), `defineParamParser()`, `defineParamParserRaw()`, `defineHashParamParser()`, Standard Schema parsers, and the `definePage()` options for path, query, and hash params.

## 1. Enable parsers

```ts
VueRouter({
  experimental: {
    paramParsers: true, // same as { dir: 'src/params' }
  },
})
```

Without this option, the route map has only path params, as strings. Query params, hash params, and parser types are missing.

## 2. Replace manual coercion

| Before                                         | After                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `:id(\\d+)` + `Number(route.params.id)`        | `users/[id=int].vue`, `route.params.id` is a number                          |
| a custom regexp that the parser does not cover | `definePage({ params: { path: { id: { parser: 'int', re: /\d{1,6}/ } } } })` |
| `beforeEach` guard that rejects bad values     | parser `get` that calls `miss()`                                             |
| `new Date(route.params.date)` in the component | `src/params/date.ts` + `[date=date].vue`                                     |
| `Number(route.query.page) \|\| 1`              | `definePage({ params: { query: { page: { parser: 'int', default: 1 } } } })` |

Navigate with typed values: `router.push({ name: '/users/[id=int]', params: { id: 42 } })`.

## 3. Pitfalls

- Query and hash params go to **`route.params`**. `route.query` still has the raw arrays. Change the reads and the navigation calls: `push({ name: route.name, params: { ...route.params, page: 2 } })`.
- A query param uses the **last** value by default. Use `format: 'array'` for all values. A raw parser always gets the array.
- A query param uses its `default` when the key is missing, when `get` throws, or when `get` returns `null` or `undefined` (for example `int` with `?page`). With `required: true` the route does not match instead. Without either, an invalid optional value is ignored with no warning.
- A path param that fails `get` does not match: the next route (for example the 404) can match.
- Errors other than `miss()` in `get` warn `R0126` in dev. Use `miss()` for invalid values.
- Define a custom parser in `src/params/<name>.ts` with a named `parser` export. Do not re-export it (`B0018`).
- Set a parser in the file name or in `definePage()`, not both (`B0021`).
- A Standard Schema parser is one-way: the URL is `String(value)`. Use `defineParamParser()` with `set` when that does not give the URL value back.

## 4. Check phase 3

- The route map `.d.ts` has typed params.
- No `B0018`, `B0019`, `B0021`, or `B0024` in the build output.
- An invalid value (`/users/abc` for `[id=int]`) shows the 404 page.
- The old manual coercion and validation guards are removed.
