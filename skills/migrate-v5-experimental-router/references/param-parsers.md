# Phase 3: Param parsers

Goal: parse params in the matchers, not in components or guards. A parser converts a URL string to a typed value (`get`) and back (`set`). This phase requires the experimental router (phase 2).

Docs: [Custom param parsers](https://router.vuejs.org/experimental/param-parsers.md). Use it for the parser APIs and all the `definePage()` options.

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

| Before                                         | After                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `:id(\\d+)` + `Number(route.params.id)`        | `users/[id=int].vue`, `route.params.id` is a number                          |
| a custom regexp that the parser does not cover | `definePage({ params: { path: { id: { parser: 'int', re: /\d{1,6}/ } } } })` |
| `beforeEach` guard that rejects bad values     | parser `get` that calls `miss()`                                             |
| `new Date(route.params.date)` in the component | `src/params/date.ts` + `[date=date].vue`                                     |

Navigate with typed values: `router.push({ name: '/users/[id=int]', params: { id: 42 } })`.

## 3. Migrate query reads

Do this for each query key that the audit found:

1. **Find the page that owns the key.** Declare the param in the `definePage()` of that page. If several child pages use the key, declare it in the parent (`users.vue` or `_parent.vue`): child routes inherit the query params of their parents.
2. **Pick the options from the old code.**

   | Old code                                       | `definePage({ params: { query: { ... } } })`                                                                                             |
   | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
   | `Number(route.query.page) \|\| 1`              | `page: { parser: 'int', default: 1 }`                                                                                                    |
   | `route.query.q as string`                      | `q: {}`                                                                                                                                  |
   | `[].concat(route.query.tag ?? [])`             | `tag: { format: 'array' }`                                                                                                               |
   | a guard that redirects when the key is missing | `token: { required: true }` only rejects the match: no redirect, and another route (e.g. the 404) can match. Keep the guard to redirect. |
   | parsing with a library (dates, enums, JSON)    | a custom parser in `src/params/`                                                                                                         |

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

- **In a page:** `useRoute()` is typed for that page by the `sfc-typed-router` Volar plugin.
- **In other components:** `useRoute('/search')` narrows the type to that route and its children. It does not check the route at runtime: use it only in components that this route renders.
- **As props:** `definePage({ props: true })` passes the params as props and adds them to the `defineProps()` type. Prefer this for components that are also used outside the router.
- **In navigation:** `router.push()` and `<RouterLink :to>` with a `name` check the params against the route map: `{ name: '/users/[id=int]', params: { id: 42 } }`.
- **In guards:** `to.name` narrows `to.params`: `if (to.name === '/users/[id=int]') to.params.id // number`.
- **Typed `useRouter()`:** keep the `TypesConfig.Router` augmentation from phase 2.

## 5. Pitfalls

- A query param uses the **last** value by default. Use `format: 'array'` for all values.
- A key without a value (`?active`) is the same as an empty value (`?active=`). The built-in parsers reject it: with `bool`, `?active` gives `undefined`. Add `default: false`, or write a custom parser that accepts `''`.
- An invalid query value does not prevent the match: the param uses its `default`, or has no value. Use `required: true` to reject the route instead.
- A path param that fails `get` does not match: the next route (for example the 404) can match.
- Call `miss()` in `get` for invalid values. Other errors warn `R0126`.
- Define a custom parser in `src/params/<name>.ts` with a named `parser` export. Do not re-export it (`B0018`).
- Set a parser in the file name or in `definePage()`, not both (`B0021`).

## 6. Check phase 3

- The route map `.d.ts` has typed params, and the type check passes without casts on `route.params`.
- No `route.query` reads remain for the migrated keys, and no `R0123` in the console.
- No `B0018`, `B0019`, `B0021`, or `B0024` in the build output.
- An invalid value (`/users/abc` for `[id=int]`) shows the 404 page.
- The old manual coercion and validation guards are removed.
