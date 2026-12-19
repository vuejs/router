# Custom Param Parsers

::: warning Experimental
This feature is part of the [Experimental Router](./router-resolver.md). API and ergonomics may change. Make sure you've set it up first.
:::

Param parsers transform raw URL strings into rich JS values (and back) for **path**, **query**, and **hash** params, with end-to-end TypeScript types.

[[toc]]

## The problem (current way)

In the classic router, params and query come in as `string | string[] | null`. You either:

- pin a regex inline: `path: '/users/:id(\\d+)'`. Still typed as `string`, no parsing.
- coerce by hand inside the component: `const id = Number(route.params.id)`.
- write a `beforeEach` guard to validate or redirect: cannot let other routes match.

This works but the type system can't help you, every consumer has to know the convention, and query params are even worse.

## Setup

Enable `experimental.paramParsers` in the Vue Router Vite plugin. This tells the plugin where to scan for custom parsers and registers them both at runtime and in the generated `typed-router.d.ts`.

```ts [vite.config.ts]
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import VueRouter from 'vue-router/vite'

export default defineConfig({
  plugins: [
    VueRouter({
      experimental: {
        paramParsers: {
          dir: 'src/params',
        },
      },
    }),
    vue(),
  ],
})
```

`src/params` is the default directory when setting `paramParsers` to `true`, but you can point `dir` to any project-relative folder, or to an array of folders.

The plugin scans only the top level of each folder (no nested folders). Use `include` and `exclude` to select the files:

- `include`: glob pattern(s) of parser files. Defaults to `['*.ts']`.
- `exclude`: glob pattern(s) to skip. Defaults to `['*.test.{ts,js}', '*.spec.{ts,js}']`, so tests can live next to their parsers.

## Built-in parsers

| Name     | Path | Query | Hash | Type      |
| -------- | :--: | :---: | :--: | --------- |
| `int`    |  ✅  |  ✅   |  ✅  | `number`  |
| `bool`   |  ✅  |  ✅   |  ✅  | `boolean` |
| `string` |  ✅  |  ✅   |  ✅  | `string`  |

- `int` accepts only safe integers (`42`, `-1`). Floats, empty values, and other text do not match.
- `bool` accepts only `true` and `false`. Other values, including empty ones (`?flag`), do not match.
- `string` is the default param parser and does nothing. It's equivalent to not setting the parser.

A custom parser with the same file name as a built-in one (e.g. `src/params/int.ts`) replaces it.

```vue twoslash
<!-- src/pages/users/[id=int].vue -->
<script setup lang="ts">
// @page: src/pages/users/[id=int].vue
const route = useRoute()
route.params.id // number
</script>
```

## Defining custom parsers

You define param parsers as modules exporting a `parser` in the configured param parser directory. The file name is the parser name you use in routes. For example, `src/params/uuid.ts` exports a `parser` that validates UUIDs and can be used as `[id=uuid]` in route files. The name is the file name as it is: `src/params/test-set.ts` is used as `[ids=test-set]`.

Define the `parser` export in the file itself. If you re-export it from another module (`export { parser } from './other'`), the plugin cannot detect a `defineParamParserRaw()` parser and warns, because the generated types can be wrong.

A parser is just an object with a _getter_ and a _setter_. Vue Router provides three helpers: [`defineParamParser()`](#defineParamParser), [`defineParamParserRaw()`](#defineParamParserRaw), and [`defineHashParamParser()`](#defineHashParamParser).

Reach for `defineParamParser` first, it's the most common use case for simple one-to-one transforms. Use `defineParamParserRaw` when you need to collapse multiple input shapes into one output type or you want to reject _nullish_ or array values outright. Use `defineHashParamParser` for hash params.

### `defineParamParser`

`defineParamParser` defines a single-value transform. The router wraps it for optional/repeatable usage and handles `null`/arrays for you.

```ts
// src/params/number.ts
import { defineParamParser, miss } from 'vue-router/experimental'

// pass the final type as a generic to enforce the return type of `get`
// and the input type of `set`
export const parser = defineParamParser<number>({
  get: value => {
    const n = Number(value)
    if (Number.isNaN(n)) miss(`"${value}" is not a number`)
    return n
  },
  set: value => String(value),
})
```

::: tip
Write validation logic in `get`. For a named location, the router runs `get` after `set` to normalize params, and a validation error makes resolution fail. When matching a path, a validation error skips that route so another route, such as a catch-all, can match.
:::

This gives us the possibility to transform a param to a number (including floats), while preserving the _shape_ of the original params:

- `/products/[productId=number].vue` one single param:
  - `/products/42` → `route.params.productId`: `42`
- `/products/[productIds=number]+.vue` repeatable parameter:
  - `/products/42` → `route.params.productIds`: `[42]`
  - `/products/42/24` → `route.params.productIds`: `[42, 24]`
- `/products/[[productId=number]].vue` one single optional param:
  - `/products/42` → `route.params.productId`: `42`
  - `/products` → `route.params.productId`: `null`

The logic of the param parser is simple because `defineParamParser()` handles the underlying transformation between single/array/nullish values. You just define how to get from a single string to your desired type and back.

To remove an optional path param, pass `null` when navigating. A named location without the param also removes it.

### `defineParamParserRaw`

`defineParamParserRaw` gives full control over the transformation. You must handle every shape (`null`, `undefined`, single, array) yourself, but in exchange you can collapse them all into one output type (e.g. always return a `Set<string>`, whether the input was missing, a single value, or an array).
Below, the result is always a `Set<string>`, regardless of whether the URL provided nothing, one value, or many.

What `get` receives depends on where you use the parser:

- Path param: a `string`, `null` for an absent optional param, or a `string[]` for a repeatable param (`[]` when it is absent).
- Query param: always an array of strings (`[]` when the key is absent). A key without a value (`?k`) gives `['']`. If the key is absent and the param has a `default`, `get` is not called. The plugin always uses `format: 'array'` for raw parsers. If you set `format: 'value'`, it ignores it and logs a warning when the app starts.

`set` never receives `null` or `undefined`: the router removes the param instead.

```ts
// src/params/test-set.ts
import { defineParamParserRaw } from 'vue-router/experimental'

// pass the final type as a generic so `route.params.<name>` is typed
export const parser = defineParamParserRaw<Set<string>>({
  get: value => {
    if (value == null) return new Set()
    return new Set(Array.isArray(value) ? value : [value])
  },
  set: value => [...value],
})
```

::: tip
While you can also return `null`, `undefined`, or a simple _string_ from `set`, returning an **array** is usually the best choice: an empty array `[]` is treated the same as `null` (the param is omitted), so a single `[...value]` covers every case without branching. After navigation, `get` runs again to validate the value, so any invalid combination still goes through your own check.

```ts
export const parser = defineParamParserRaw<Set<string>>({
  get: value => {
    if (value == null) return new Set()
    return new Set(Array.isArray(value) ? value : [value])
  },
  // empty Set → [] → param omitted, single → ['one'], many → ['a', 'b']
  set: value => [...value],
})
```

Here is a table of the different meaningful combinations of return values from `set` and how the router treats them for path and query params:

| `set` returns        | Path param                | Query param                   |
| -------------------- | ------------------------- | ----------------------------- |
| `null` / `undefined` | param is omitted          | param is omitted              |
| `string`             | single segment (`/value`) | single entry (`?k=value`)     |
| `string[]`           | repeatable (`/a/b/c`)     | repeated entries (`?k=a&k=b`) |

:::

### `defineHashParamParser`

`defineHashParamParser` defines a parser for the hash. `get` receives the hash contents without the leading `#` and `set` returns them. Unlike `defineParamParser`, it does not wrap arrays or nullish values.

A route has only one hash param. To read several values from the hash, return an object:

```ts
// src/params/section.ts
import { defineHashParamParser, miss } from 'vue-router/experimental'

export const parser = defineHashParamParser<{ heading: string; tab: string }>({
  get: hash => {
    const [heading, tab] = hash.split('/')
    if (!heading || !tab) miss()
    return { heading, tab }
  },
  set: ({ heading, tab }) => `${heading}/${tab}`,
})
```

### `defineQueryParser`

`defineQueryParser` defines a parser that reads the whole query and adds several params to `route.params`. Use it when params depend on each other or when the query keys are not known in advance, e.g. a set of filters:

```ts
// src/params/search.ts
import { defineQueryParser } from 'vue-router/experimental'

export const parser = defineQueryParser({
  get: query => ({
    q: query.q?.[0] ?? '',
    tags: query.tag ?? [],
  }),
  set: ({ q, tags }: { q?: string; tags?: string[] }) => ({
    q: q || undefined,
    tag: tags,
  }),
})
```

- `get` receives the whole query: each key has an array of strings. It returns the params to add. Call `miss()` or return `null` to not match the route (see [Errors](#Errors)).
- `set` receives all the params of the route and returns the query keys to write. A nullish value or an empty array removes the key. Keys that `set` does not return keep their current value, so return `undefined` for a key to remove it.
- The type of `get`'s result types `route.params`. The type of the `set` argument types the params accepted when navigating. Make its properties optional to not require them in every location.

Query parsers live in the same folders as param parsers, but they have their own registry: use them only in [`$parsers`](#Query-parsers).

## Errors

Call `miss(reason?)` in `get` to mark the value as not matching. The router skips the route (treat it like a 404 candidate). If `get` throws any other error, the router also skips the route, but in development it logs a warning because the error is probably a bug.

This applies to path params and to `required` query and hash params. For optional query and hash params, any error in `get` does not skip the route: the param falls back to its `default`, or to `undefined`. The router does not log a warning in this case.

A [query parser](#defineQueryParser) has no `default` or `required` option, so it behaves like a required param: an error in `get`, or a `null` result, skips the route. In a `_parent.vue` file, it also skips all its child pages. To keep matching with an invalid value, return a fallback value from `get` instead.

## Standard Schema (Zod / Valibot)

Any [Standard Schema](https://standardschema.dev) compatible schema can be used directly as a parser:

```ts
// src/params/month-zod.ts
import { z } from 'zod'
export const parser = z.coerce.number().int().min(1).max(12)
```

::: warning
Standard Schema is one-way: it parses input but cannot serialize back. The router stringifies the value with `String(value)` when navigating, so this only works when `String(parsed) === original`. See [standard-schema#14](https://github.com/standard-schema/standard-schema/issues/14). For anything more complex, use `defineParamParser` with an explicit `set`.
:::

The schema must validate synchronously. In development, an async schema throws an error. A validation issue is a `miss()`: its messages become the reason.

A [query parser](#defineQueryParser) also accepts a schema as `get`:

```ts
// src/params/list-options.ts
import { z } from 'zod'
import { defineQueryParser } from 'vue-router/experimental'

export const parser = defineQueryParser({
  get: z.object({
    tags: z.array(z.string()).default([]),
    sort: z
      .tuple([z.enum(['asc', 'desc'])])
      .transform(([sort]) => sort)
      .default('asc'),
  }),
  set: ({ tags, sort }: { tags?: string[]; sort?: 'asc' | 'desc' }) => ({
    tags,
    sort,
  }),
})
```

- The schema receives the whole query, where each value is an array of strings. Use arrays or tuples for the values, e.g. `z.tuple([z.string()])` for one value.
- `set` stays required: a schema cannot write the query back.
- A validation issue skips the route, like a [`miss()`](#Errors). Users often change the query by hand, so use `.catch()` on a field to fall back to a value instead, e.g. `z.tuple([z.enum(['asc', 'desc'])]).transform(([sort]) => sort).catch('asc')`.

## Using parsers in routes

### Path params

You can either _rename your file_ to include `=parser` within a _param segment_: `[productId]` -> `[productId=uuid]`, or you can declare the parser through `definePage` without renaming the file:

```vue
<!-- src/pages/users/[id].vue -->
<script setup lang="ts">
definePage({
  params: {
    path: {
      id: 'number',
    },
  },
})
</script>
```

Set the parser to `null` to remove the parser of the file name (e.g. use `id: null` in `[id=int].vue` to get a `string` again).

`params.path` only changes the params of the page's own path segment. Usually, this segment comes from the file name. If the page sets a `path` override in `definePage()`, the override replaces the file name, and `params.path` changes the params of the override instead. This also works on a page with a static file name:

```vue
<!-- src/pages/latest.vue -->
<script setup lang="ts">
definePage({
  path: '/:id',
  params: {
    path: {
      id: 'int',
    },
  },
})
</script>
```

`params.path` never changes the params of a folder. Declare a param of a folder (e.g. `tab` in `src/pages/settings/[[tab]]/[[subtab]].vue`) in the parent component of that folder: `settings/[[tab]]/_parent.vue`, or [`settings/[[tab]].vue`](../file-based-routing/file-based-routing#Parent-components-next-to-route-folders) if it exists. Its child pages get the same param. If the folder has no parent component, create a [`_parent.vue`](../file-based-routing/file-based-routing#Nested-Routes) that renders its children with `<RouterView>`.

Use the object form to also restrict the values the param matches with a custom regexp:

```vue
<!-- src/pages/[org].vue -->
<script setup lang="ts">
definePage({
  params: {
    path: {
      // only matches `/@vuejs`, not `/vuejs`
      org: { re: /@\w+/ },
      // or combine it with a parser
      // org: { parser: 'org', re: /@\w+/ },
    },
  },
})
</script>
```

The regexp is inserted as a group inside the regexp of the whole path, so it must only describe the value of the param:

- It must not contain capturing groups, use `(?:...)` instead.
- It must not match an empty value (e.g. `/a*/`).
- Do not use anchors like `^` or `$`: they apply to the whole path, not to the param value.
- Its flags are ignored: paths are matched case-insensitively unless you set the `caseSensitive` option of the plugin to `true`.

For repeatable params, each value must match the regexp, so the regexp should not match `/` (e.g. use `[^/]+` instead of `.+`). Set `re` to `null` to use the default regexp.

### Query params

Declared inside `definePage()`:

```vue
<script setup lang="ts">
definePage({
  params: {
    query: {
      // single value (last one wins if multiple are provided)
      page: { parser: 'int', format: 'value', default: 1 },
      // array form: ?tag=a&tag=b → ['a','b']
      tag: { parser: 'string', format: 'array' },
      // shorthand for { parser: 'bool' }
      expanded: 'bool',
    },
  },
})
</script>
```

Options per query field:

- `parser`: parser name (from `src/params/*`). Omit for raw string.
- `format`: `'value'` (single, takes the **last** value if the URL has several) or `'array'`.
- `default`: value or `() => value` used when the param is missing, when `get` throws (e.g. `int` with `?page`, a key without a value), or when `get` returns `undefined` or `null`.
- `required`: rejects the match in these same cases instead. You cannot use it with `default`.

Without `default` or `required`, a missing or invalid `format: 'value'` param is `undefined` (e.g. `route.params.page` is `number | undefined`). For a key without a value, `get` receives `''`. The built-in parsers reject `''`, so with `bool`, `?active=true` gives `true` but `?active` gives `undefined`. Set a `default` to get a value instead (e.g. `default: false` makes `?active` and a missing key `false`), or write a [custom parser](#defineParamParser) that accepts `''`.

A `format: 'array'` param is never `undefined`. When `get` throws:

- a `required` param rejects the match.
- a param with a `default` uses the `default`.
- an optional param without a `default` calls `get([])` again. Without a parser, or with `int`, `bool`, or `string`, the result is `[]` (e.g. `int` with `?ids=abc`). This way, `route.params.ids` is always an array (e.g. `number[]`).

::: danger
When a `format: 'array'` param is missing, the router uses the `default` and does not call `get`. Without a `default`, the router gives `[]` to `get`. For this reason, a parser used with `format: 'array'` must not throw for `[]`: it must return its empty value (e.g. `new Set()`). If it throws, the route does not match, even when the param is missing from the URL.
:::

To remove an optional query param or one with a `default`, set it to `undefined` when navigating (e.g. `router.push({ params: { page: undefined } })`). The key is removed from the URL and `route.params.page` falls back to the `default`. Other query keys are kept.

Query keys that you do not declare stay in `route.query` as arrays. To read one of them as a single string, use `String(route.query.q ?? '')`. See [Query values are arrays](./router-resolver.md#Query-values-are-arrays).

### Query parsers

List the [query parsers](#defineQueryParser) of a page in the `$parsers` key of `params.query`:

```vue
<script setup lang="ts">
definePage({
  params: {
    query: {
      $parsers: ['search', 'pagination'],
      sort: { parser: 'string', default: 'date' },
    },
  },
})
</script>
```

Give each param one name in the whole chain of routes: a query parser of a `_parent.vue` file and a query param of a child page must not give the same param. Otherwise the param has a different value in the parent component depending on the child page, and its type becomes `never`.

Like query params, query parsers of a `_parent.vue` file apply to its child pages.

### Hash params

Declare one named hash param in `definePage()`. Without a parser, the param is the hash contents without `#`:

```vue
<script setup lang="ts">
definePage({
  params: {
    hash: { heading: {} },
  },
})
// no hash → undefined, `#` → '', `#setup` → 'setup'
</script>
```

Use a native parser like `int`, or a custom one like the `section` parser above:

```vue
<script setup lang="ts">
definePage({
  params: {
    hash: {
      // `#2` → 2, no hash or `#abc` → 1
      page: { parser: 'int', default: 1 },
    },
  },
})
</script>
```

```ts
// in another page component: hash: { section: 'section' }
router.push({
  name: '/guide',
  params: { section: { heading: 'setup', tab: 'vue' } },
})
// → /guide#setup/vue
```

Options:

- `parser`: parser name. Omit it to use `string`.
- `default`: value or `() => value` used when the hash is absent, the parser throws, or it returns `undefined`.
- `required`: reject the match in these same cases instead. You cannot use it with `default`.

Hash params are optional by default: their type includes `undefined` unless you set a `default`. An absent hash never calls the getter. Other parsed values, such as `null`, `0`, or `''`, are kept as they are.

Without a parser, the default must be a `string` or `null`. For other types, set a parser: `{ default: 0 }` is invalid, `{ parser: 'int', default: 0 }` is valid. If code generation cannot infer the type of a default without a parser, it uses `unknown`.

When you navigate, you can omit an optional hash param or one with a default. Set it to `undefined` (or `null` if its type allows it) to remove the hash. The router adds the `#` to the result of `set`, then runs `get` on it to validate and normalize the value.
