# Phase 5: Adopt the v6 defaults

Goal: remove the settings and APIs that keep the v4 behavior. Phases 1 to 4 keep them so that each phase changes only one thing. Vue Router 6 changes these defaults and removes the deprecated APIs, so do this phase before the v6 upgrade. Do it last, after the other phases pass their tests.

Give the user the list below with the current state of each item. Change only the items that the user accepts. For each item that you keep, tell the user why.

## 1. Case-sensitive paths

Set `caseSensitive: true` in the plugin options. It is the default in v6. Then `/About` does not match `/about`: each page has one URL.

The app relies on case-insensitive paths if one of these is true:

- A route path or a page file name has uppercase letters, and links or users write it in a different case.
- Links are hand-written strings (`<a href>`, `to="/Users"`), not named locations.
- URLs leave the app: emails, QR codes, printed or marketing links, other sites.

## 2. Trailing slash

Remove `trailingSlash: 'ignore'`. The default `'never'` matches `/users` but not `/users/`. `'always'` matches only `/users/`.

The app relies on `'ignore'` if one of these is true:

- The host or server redirects `/users` to `/users/`. Static hosts (Netlify, GitHub Pages) and SSG output (`users/index.html`) often do this. The app code does not show it: ask the user. To adopt `'always'` or `'never'` on these hosts, see [Static hosts](https://router.vuejs.org/experimental/router-resolver.md#Static-hosts).
- Links, the sitemap, or canonical tags use a trailing slash.
- URLs with a trailing slash leave the app (see the case section).

Splats (`[...path]`) ignore this option.

## 3. Old inbound URLs

The app code cannot show which URLs users and other sites already have. Ask the user to check the server logs or analytics for URLs with uppercase letters or a trailing slash.

If old URLs are in use, the strict defaults can still work: add a permanent (301) redirect to the canonical URL on the server or host. It costs no bundle size. Do not add a router guard for this unless the user cannot change the server.

## 4. Deprecated APIs

Start the dev server, open each route, and read the console and the build output. Remove each deprecation:

| Diagnostic or API                     | Change                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `R0025`: a guard calls `next()`       | return the value: `next()` becomes `return`, `next(false)` becomes `return false`, `next('/x')` becomes `return '/x'` |
| `D0001`: `beforeEnter`                | [experimental-router.md](experimental-router.md#beforeenter)                                                          |
| `D0003`: `<RouterLink custom>`        | [experimental-router.md](experimental-router.md#1-setup)                                                              |
| `B0030`: `caseSensitive` is not set   | section 1                                                                                                             |
| `B0033`: `@default` view suffix       | rename the file                                                                                                       |
| `R1002`: `new NavigationResult()`     | `reroute()`                                                                                                           |
| `scrollBehavior`                      | phase 4: [scroll-restoration.md](scroll-restoration.md)                                                               |
| `OptionsApiPlugin` with route options | optional: move the options to `onBeforeRouteUpdate()`, `onBeforeRouteLeave()`, and data loaders                       |

A `next()` call in `beforeRouteEnter` that receives the instance (`next(vm => ...)`) is not a simple return: see [before-route-enter.md](before-route-enter.md).

## 5. Verify

Run the tests from the audit ([Lock the current behavior](audit.md#6-lock-the-current-behavior)). The tests that assert URLs with uppercase letters or a trailing slash fail on purpose: update them only for the items that the user accepted.
