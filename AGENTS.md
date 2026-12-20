# AGENTS.md

## Verifying bugs

- Write a failing test (not temporary)
- Ensure the bug is realistic: a bug real users/devs will encounter
- Fix it, keep bundle size impact minimal
- Refactor if possible to reduce complexity and bundle size
- Before you declare a bug fixed or behavior supported, check the relevant public contract: docs, types, and tests. Distinguish runtime behavior from behavior users can rely on. Report gaps or conflicts before you choose a fix.
- In codegen specs (e.g. `generateRouteResolver.spec.ts`), assert the shape of generated code with inline snapshots or `toContain`. To test how generated code behaves, generate it and evaluate it (e.g. `generated-matcher.spec.ts`). Do not hand-write the code that codegen emits.

## Writing tests

- Write at the right layer
- Make them readable
- No redundancy
- In type tests, put `@ts-expect-error` on the line that has the error: split objects and arrays across lines to isolate it. Do not put it on the whole call, unless TypeScript reports the error on the whole argument (e.g. a missing property).

## Docs

- Natural language and sections that follow each other
- Ensure no information is duplicated across docs
- Cross reference other docs when needed
- Terms: write _page component_ for a component file that file-based routing turns into a route, including `_parent.vue` and named views. Write _route component_ only for any component that a route record renders, also with a manual `routes` array. Do not write _page_ alone for the file: it also means the rendered screen and the `page` query param of the examples.

## CI

When you upgrade `playwright` or `@playwright/test`, also update the Playwright container image in `.github/workflows/playwright.yml` to the same version. The image is pinned by digest: get the new digest from `https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble` (`Docker-Content-Digest` header) and update the version in the comment.

## Skills

### `packages/router/skills/migrate-v5-experimental-router`

Keep this skill in sync with file-based routing, the experimental router, param parsers, and scroll restoration. Reference paths below are relative to this skill.

#### Behavior and features

- Update the matching reference when you change `experimental_createRouter`, the resolver, matchers, param parsers, `definePage()` resolver codegen, `ScrollRestoration`, or `onRouteRendered` behavior.
- When you implement a missing feature (for example `addRoute()`, `props`, or `definePage()` path overrides), remove it from `references/limitations.md` and document the new API.
- When you deprecate an API or change a default for v6 (for example `caseSensitive`), add it to `references/v6-defaults.md`.

#### Diagnostics

Add new diagnostics used by these features to `references/diagnostics.md`.
