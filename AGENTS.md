# AGENTS.md

Before you declare a bug fixed or behavior supported, check the relevant public contract: docs, types, and tests. Distinguish runtime behavior from behavior users can rely on. Report gaps or conflicts before you choose a fix.

In codegen specs (e.g. `generateRouteResolver.spec.ts`), assert the shape of generated code with inline snapshots or `toContain`. To test how generated code behaves, generate it and evaluate it (e.g. `generated-matcher.spec.ts`). Do not hand-write the code that codegen emits.

Keep generated code minimal. Omit arguments that equal their defaults (e.g. trailing `false` in `new MatcherPatternPathStatic('/about')`) and options that cannot change the result (e.g. case or trailing slash for `/`).

When you upgrade `playwright` or `@playwright/test`, also update the Playwright container image in `.github/workflows/playwright.yml` to the same version. The image is pinned by digest: get the new digest from `https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble` (`Docker-Content-Digest` header) and update the version in the comment.
