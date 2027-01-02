# Diagnostics during the migration

Vue Router reports problems with stable codes. Runtime codes (`D`, `R`) show in the browser console, in dev only. Build codes (`B`) show in the dev server and build output. Each message has its own `why` and `fix` text: read it first. All definitions are in [runtime diagnostics](https://github.com/vuejs/router/blob/main/packages/router/src/diagnostics.ts) and [build diagnostics](https://github.com/vuejs/router/blob/main/packages/router/src/unplugin/diagnostics.ts) (development branch: select the installed release tag).

This list has the codes that the migration usually causes.

## Runtime

| Code               | Cause                                                           | Phase |
| ------------------ | --------------------------------------------------------------- | ----- |
| `D0001`            | a record uses `beforeEnter`                                     | 2     |
| `D0002`            | a query value is not an array                                   | 2     |
| `D0003`            | `<RouterLink custom>` is deprecated                             | 2     |
| `R0004`            | no route matches the location of a navigation                   | 1, 2  |
| `R0008`            | a record redirect is relative                                   | 2     |
| `R0122`            | an optional param is removed with `undefined` or `''`           | 2     |
| `R0129`, `R0130`   | a relative location has no current route to resolve against     | 2     |
| `R0132`            | `addRoute()` or `removeRoute()` replaced the current route      | 2     |
| `R0134`            | `OptionsApiPlugin` with the Options API disabled in Vue         | 2     |
| `R0133`            | a custom path matcher in `addRoute()` of a dynamic resolver     | 2     |
| `R0123`            | a `query` value is ignored: a param sets the key                | 3     |
| `R0125`, `R0126`   | params do not match a named location, or a parser threw         | 3     |
| `R0040` to `R0042` | the `el` of a scroll position is invalid or missing             | 4     |
| `R0043`            | two `useScrollRestoration()` calls share a key                  | 4     |
| `R0044`            | `useScrollRestoration()` without the plugin                     | 4     |
| `R1002`            | a data loader returns `new NavigationResult()`. Use `reroute()` | any   |
| `R0025`            | a navigation guard calls `next()`                               | 5     |

`Record "x" not found` (thrown, no code): the route name does not exist. Use the generated name.

`Invalid params for "x"` (thrown, no code): the route rejects the params, query, or hash, for example because a required param is missing. In dev, `R0125` also shows.

## Build (file-based routing)

| Code               | Cause                                                         |
| ------------------ | ------------------------------------------------------------- |
| `B0030`            | `caseSensitive` is not set in the plugin options              |
| `B0032`            | a file replaces another (`users.vue` and `users/_parent.vue`) |
| `B0036`            | two files give pages at the same URL                          |
| `B0033`            | the `@default` view suffix is deprecated                      |
| `B0038`            | a `<route>` block sets `props` that is not a boolean          |
| `B0039`            | a build-time hook reads a runtime-only `definePage()` meta    |
| `B0002`            | `definePage()` uses a `<script setup>` variable               |
| `B0020`            | more than one `definePage()` call                             |
| `B0004`, `B0005`   | `name` or `path` in `definePage()` is not a literal           |
| `B0007`, `B0008`   | `alias` in `definePage()` is not a literal or literal array   |
| `B0040`            | `definePage()` has a spread or a computed key                 |
| `B0025`            | a regexp is in both `path` and `params.path`                  |
| `B0037`            | an `addParams()` default value is not JSON serializable       |
| `B0018`            | a param parser is re-exported                                 |
| `B0019`            | unknown parser name                                           |
| `B0021`            | a parser is set in the file name and in `params.path`         |
| `B0041`            | `params.path` names a param that is not in the page segment   |
| `B0022`            | more than one hash param                                      |
| `B0042`            | a query param other than `$parsers` has a list of parsers     |
| `B0023`, `B0024`   | invalid custom `re` for a path param, or `re` on a splat      |
| `B0027` to `B0029` | invalid param name or position in a file name                 |

A missing parser also logs `Parameter parser "x" not found` in the browser: create `src/params/x.ts`.
