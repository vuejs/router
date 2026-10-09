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

## Docs

- Natural language and sections that follow each other
- Ensure no information is duplicated across docs
- Cross reference other docs when needed

## CI

When you upgrade `playwright` or `@playwright/test`, also update the Playwright container image in `.github/workflows/playwright.yml` to the same version. The image is pinned by digest: get the new digest from `https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble` (`Docker-Content-Digest` header) and update the version in the comment.

## Skill: `skills/migrate-v5-experimental-router`

This skill documents the migration to file-based routing, the experimental router, param parsers, and scroll restoration. Keep it in sync with the code:

- When you add, remove, or rename an export in `packages/router/src/experimental/index.ts`, update `skills/migrate-v5-experimental-router/references/exports.md` and the reference that covers the feature. Then run `node skills/migrate-v5-experimental-router/scripts/check-exports.mjs`. It must pass.
- When you change behavior of `experimental_createRouter`, the resolver, matchers, param parsers, `definePage()` codegen for the resolver, `ScrollRestoration`, or `onRouteRendered`, update the matching reference file.
- When you implement a missing feature (for example `addRoute()`, `props`, or `definePage()` path overrides), remove it from `references/limitations.md` and document the new API.
- When you add a diagnostic used by these features, add it to `references/diagnostics.md`.
