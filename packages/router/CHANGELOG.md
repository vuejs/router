## [5.7.7](https://github.com/vuejs/router/compare/v5.7.6...v5.7.7) (2026-12-24)

### Bug Fixes

- avoid crash on filename wrong usage ([b477cdb](https://github.com/vuejs/router/commit/b477cdbada076e38e96346d76b1fcbc3b6544b3f))
- **experimental:** keep index links active across groups ([cb1a38e](https://github.com/vuejs/router/commit/cb1a38e9936b3b23d4899660264b9cd510118b1e))
- **experimental:** keep pass-through records with query params ([9d0db31](https://github.com/vuejs/router/commit/9d0db31cae758d92ca33a1098d9ad62e36781bec))
- **experimental:** no path on alias copies of groups ([201a743](https://github.com/vuejs/router/commit/201a7435bb53c03539197293899743d7c77e2ef5))
- **experimental:** warn on query parsers outside of $parsers ([73e3e54](https://github.com/vuejs/router/commit/73e3e54218def66de09d5777a5637c70befdaa7f))
- **types:** allow class, style and key on the Vapor RouterView ([#3067](https://github.com/vuejs/router/issues/3067)) ([a159260](https://github.com/vuejs/router/commit/a15926043a286ea001243802a5333c44badc3da7))
- **unplugin:** only import parsers used with their kind ([c57c02f](https://github.com/vuejs/router/commit/c57c02f878f54b45a14aee90868897188619a683))
- **unplugin:** report a missing parser once, on the route that declares it ([e46ae51](https://github.com/vuejs/router/commit/e46ae51d2f81e39640614a80131e0a73535b8404))
- **unplugin:** unwrap TS expressions in $parsers ([ca34dd1](https://github.com/vuejs/router/commit/ca34dd100f900c0744e4e4b63a082e905a109c58))
- **unplugin:** warn on unknown query parsers in $parsers ([99f7ceb](https://github.com/vuejs/router/commit/99f7ceba426f722631e8a3e64e3467e63e638dfe))

### Features

- **experimental:** add query parsers ([8adf183](https://github.com/vuejs/router/commit/8adf1838fa9eeb8a33e4cdffcb82177b9cd9b39e))
- **experimental:** support query parsers in addParams and compileQueryMatcher ([d09c4fc](https://github.com/vuejs/router/commit/d09c4fc43a246d650f997f372067f8d650e72272))

## [5.7.6](https://github.com/vuejs/router/compare/v5.7.5...v5.7.6) (2026-12-18)

### Bug Fixes

- **experimental:** allow omitting optional path params on push ([#3059](https://github.com/vuejs/router/issues/3059)) ([a7c5e28](https://github.com/vuejs/router/commit/a7c5e28b207505fa79989b4a6d94b6dc73e026ef))
- **experimental:** require params on absolute locations ([#3062](https://github.com/vuejs/router/issues/3062)) ([d7eb70b](https://github.com/vuejs/router/commit/d7eb70b4763a3697e0a6ae7951c9acd803391d0c))
- **experimental:** warn about non-array query values in resolve() ([#3061](https://github.com/vuejs/router/issues/3061)) ([0d48cbf](https://github.com/vuejs/router/commit/0d48cbfb2cb55c5806fae90b1af1dd859c19ff62))
- **unplugin:** warn for unknown params.path names ([#3060](https://github.com/vuejs/router/issues/3060)) ([49b808a](https://github.com/vuejs/router/commit/49b808a76af3c5be9761600d224325995821ed9b))

## [5.7.5](https://github.com/vuejs/router/compare/v5.7.4...v5.7.5) (2026-12-17)

### Bug Fixes

- **experimental:** options-api global fallback ([d012a0e](https://github.com/vuejs/router/commit/d012a0eabbcfc5b3eae03b6a13e5d9b714af7219))

### Features

- **experimental:** add back $router and $route ([#3055](https://github.com/vuejs/router/issues/3055)) ([a340cfe](https://github.com/vuejs/router/commit/a340cfef5b7e1926aa8e9adbfbd0c7c1f1b3b99f))

## [5.7.4](https://github.com/vuejs/router/compare/v5.7.3...v5.7.4) (2026-12-17)

### Bug Fixes

- **types:** support TS 7 AST in the content mapper typed router ([#3054](https://github.com/vuejs/router/issues/3054)) ([40669e0](https://github.com/vuejs/router/commit/40669e0618ef7d6295a7561fb06fe9f012d58b2d))
- **volar:** use ts.idText for identifiers in vue-tsc ([4c1f1fb](https://github.com/vuejs/router/commit/4c1f1fbd5bc9dd82cbdbf473e770450f1a7de234))

## [5.7.3](https://github.com/vuejs/router/compare/v5.7.2...v5.7.3) (2026-12-17)

### Bug Fixes

- allow meta in extendRoute ([#3044](https://github.com/vuejs/router/issues/3044)) ([bd6ddab](https://github.com/vuejs/router/commit/bd6ddabbfa3d27d3b614714377331ff728187c89))
- allow ts only in definepage ([#3048](https://github.com/vuejs/router/issues/3048)) ([979c313](https://github.com/vuejs/router/commit/979c3138b4788ea63346c7b68e5166fa2ef0c964))
- **experimental:** add missing base to history ([#3041](https://github.com/vuejs/router/issues/3041)) ([91bd3c8](https://github.com/vuejs/router/commit/91bd3c820973a0f7e67ceae536bc2e444b83c189))
- **experimental:** decode hash before scrolling ([#3050](https://github.com/vuejs/router/issues/3050)) ([6116863](https://github.com/vuejs/router/commit/6116863c4f45571e6bad790c4cab0ebd1246d387))
- **experimental:** improve scroll restoration defaults ([#3053](https://github.com/vuejs/router/issues/3053)) ([6bcdd74](https://github.com/vuejs/router/commit/6bcdd74c7d4dc20acb4e4d554ab8bb6340edcc9b))
- **experimental:** nested scroll restoration with manual ([#3052](https://github.com/vuejs/router/issues/3052)) ([db7a2d1](https://github.com/vuejs/router/commit/db7a2d1c6caf3a48b261b8caf9f54cfd2ed5e53e))
- **experimental:** report route names in component warnings ([#3045](https://github.com/vuejs/router/issues/3045)) ([f1cf633](https://github.com/vuejs/router/commit/f1cf6332a71174684df0289d26ba8b89f1f11d7c))
- **types:** do not rely on node methods in the typed router Volar plugin (fix [#3038](https://github.com/vuejs/router/issues/3038)) ([#3039](https://github.com/vuejs/router/issues/3039)) ([432107d](https://github.com/vuejs/router/commit/432107d3508164a22814cedb955976f4f18adc56))

### Features

- **experimental:** copy children of aliased routes in file-based routing ([#3042](https://github.com/vuejs/router/issues/3042)) ([59e45b9](https://github.com/vuejs/router/commit/59e45b944dbdfc8a525f9e9fe66d187d3681bdba))
- **experimental:** expose getLinkState ([#3040](https://github.com/vuejs/router/issues/3040)) ([ddeb777](https://github.com/vuejs/router/commit/ddeb777817c9213b20493f23dba8cf18cd5549e5))
- **experimental:** less warnings ([a3b3fb5](https://github.com/vuejs/router/commit/a3b3fb5c6c714f4ea28bbe578c3280e1a8807b9a))
- **unplugin:** add parsersFrom option to compileStringPathMatcher ([#3047](https://github.com/vuejs/router/issues/3047)) ([768ed9c](https://github.com/vuejs/router/commit/768ed9ced7ee674d5e863823f20b01f338342471))
- **unplugin:** export generateResolverModule for route trees ([fc6bbe9](https://github.com/vuejs/router/commit/fc6bbe9b64162772ecde9b20417b4945c2d102d7))

## [5.7.2](https://github.com/vuejs/router/compare/v5.7.1...v5.7.2) (2026-12-16)

- feat(experimental)! linkClass to replace activeLinkClass (#3032) ([974c68e](https://github.com/vuejs/router/commit/974c68e86af26f3f79e37d255a10b18b345cf8f6)), closes [#3032](https://github.com/vuejs/router/issues/3032)
- refactor(experimental)!: make ?q and ?q= equivalent (#3001), closes [#3001](https://github.com/vuejs/router/issues/3001)

### Bug Fixes

- **types:** match router.resolver from auto-resolver ([#3015](https://github.com/vuejs/router/issues/3015)) ([8639d4c](https://github.com/vuejs/router/commit/8639d4c16624c85072dd2a358082e17159eacbbc))
- **unplugin:** filter skipped nodes in route records ([#3036](https://github.com/vuejs/router/issues/3036)) ([a0db39d](https://github.com/vuejs/router/commit/a0db39dec05874ec99332d812e98bb1898f02aff))
- **unplugin:** sort group pages before sibling layouts ([#3020](https://github.com/vuejs/router/issues/3020)) ([9cf88ea](https://github.com/vuejs/router/commit/9cf88ea468a4b813355f5ea6ec973924a6fcd286)), closes [#3018](https://github.com/vuejs/router/issues/3018)

### Features

- expose definePage primitives ([#3033](https://github.com/vuejs/router/issues/3033)) ([b394379](https://github.com/vuejs/router/commit/b394379ef66754159c25e2653a967d8ce662b462))
- expose query helpers ([#3031](https://github.com/vuejs/router/issues/3031)) ([73de7c9](https://github.com/vuejs/router/commit/73de7c9fe7673df1832675ccafaf9b773b85cd0e))
- **types:** support typed routes in @vue/content-mapper ([#3024](https://github.com/vuejs/router/issues/3024)) ([a717254](https://github.com/vuejs/router/commit/a717254f8f86b5080015c4a670301ce56ec3470f))
- **unplugin:** expose param parser build tools ([#3016](https://github.com/vuejs/router/issues/3016)) ([37c64c2](https://github.com/vuejs/router/commit/37c64c20a43249be03b7c8900b27913c1f1c0989))
- **unplugin:** read static props from the route tree ([#3034](https://github.com/vuejs/router/issues/3034)) ([e08af2f](https://github.com/vuejs/router/commit/e08af2ff0e06d63015890074ea8feb319aeb7c85))

### Performance Improvements

- **data-loaders:** skip transform sourcemaps when not needed ([#3021](https://github.com/vuejs/router/issues/3021)) ([d6acf4e](https://github.com/vuejs/router/commit/d6acf4e86eeefb7b60ed87adfc5108824351d6ad))

### BREAKING CHANGES

- make the query parser treat `?q` and `?q=` the same: as
  an empty string. This aligns with how browser APIs treat empty query values

- The `bool` param parser only accepts `true` and `false`. Case variants and empty values no longer match.

- the experimental router no longer accepts the

  `linkActiveClass` and `linkExactActiveClass` options. Use `linkClass`
  instead. It receives the active state of the link (0, 1, or 2) and its
  props, and returns the class:

  ```diff
   experimental_createRouter({
  -  linkActiveClass: 'active',
  -  linkExactActiveClass: 'exact-active',
  +  linkClass: (state, props) => ({
  +    [props.activeClass ?? 'active']: state > 0,
  +    [props.exactActiveClass ?? 'exact-active']: state > 1,
  +  }),
   })
  ```

## [5.7.1](https://github.com/vuejs/router/compare/v5.7.0...v5.7.1) (2026-12-11)

### Bug Fixes

- **types:** add back RouterHistory to classic Router ([d8dac66](https://github.com/vuejs/router/commit/d8dac66d16c0ddb2a45dcdc3360b92736b856adc)), closes [#3011](https://github.com/vuejs/router/issues/3011) [#3012](https://github.com/vuejs/router/issues/3012)
- **unplugin:** do not report a parent file with its index child ([#3010](https://github.com/vuejs/router/issues/3010)) ([a639d75](https://github.com/vuejs/router/commit/a639d757d27d0b2216335838731583ea3cc41a83))

### Performance Improvements

- **unplugin:** skip transform sourcemaps when builds don't emit them ([#3014](https://github.com/vuejs/router/issues/3014)) ([116006c](https://github.com/vuejs/router/commit/116006c81ee3978a9dfa50297482213d05f619c6))

# [5.7.0](https://github.com/vuejs/router/compare/v5.6.1...v5.7.0) (2026-12-10)

- feat(experimental)!: use a history entry key by default ([0f5b104](https://github.com/vuejs/router/commit/0f5b104512163d0eacc2fd9ece9c5e461216c487))
- feat(experimental)!: give restore the navigation context ([4dc88b1](https://github.com/vuejs/router/commit/4dc88b1872cb392d042a5d809ec35eee6e681cf0))
- fix(experimental)!: null query values use the default or miss if required (#2994) ([2abbb9c](https://github.com/vuejs/router/commit/2abbb9c9d9022c88d28d7d7298755cc25bebd60b)), closes [#2994](https://github.com/vuejs/router/issues/2994)

### Bug Fixes

- **data-loaders:** compatibility with pinia colada v2 ([#3003](https://github.com/vuejs/router/issues/3003)) ([c2a5eea](https://github.com/vuejs/router/commit/c2a5eea2c4bbd4fc7c3d4240e9a2209013eab8bc))
- **history:** give browser-made entries their own position ([740cf47](https://github.com/vuejs/router/commit/740cf47744e5146379c1582eae4f33c913bdcc50))
- **scroll-restoration:** check from in duplicated navigations ([003fe9e](https://github.com/vuejs/router/commit/003fe9ed4586fadc3fa202afe5388247e1d2be53))
- **scroll-restoration:** correct context on duplicated hash after travers ([deee3c3](https://github.com/vuejs/router/commit/deee3c3e63ebec20203248ee5b24e7ce8ca6509d))
- **unplugin:** do not flag same-url routes as conflicts ([#2792](https://github.com/vuejs/router/issues/2792)) ([333692e](https://github.com/vuejs/router/commit/333692edbf4b7ff0f9e65aab360059b573e0ebe9)), closes [#2791](https://github.com/vuejs/router/issues/2791)
- **unplugin:** keep parent nodes with components when removing children ([#2991](https://github.com/vuejs/router/issues/2991)) ([57b2ad6](https://github.com/vuejs/router/commit/57b2ad6168c3129f23fabd882defe572cf5ea097))

### Features

- EditableTree.insertFile() ([#3000](https://github.com/vuejs/router/issues/3000)) ([99aa32d](https://github.com/vuejs/router/commit/99aa32d3b108119cfe5f94aa31e098b2f78f617f))
- **experimental:** add createDynamicResolver ([#2963](https://github.com/vuejs/router/issues/2963)) ([eecd630](https://github.com/vuejs/router/commit/eecd63008274a6de9d03e8f19e04a300edad5d70))
- **experimental:** createNavigationHistory ([#2999](https://github.com/vuejs/router/issues/2999)) ([37b8e9e](https://github.com/vuejs/router/commit/37b8e9e506fef3119f340fa4ee9a5297911fa141))
- **experimental:** dynamic resolver from auto-resolver ([#3004](https://github.com/vuejs/router/issues/3004)) ([33ed27c](https://github.com/vuejs/router/commit/33ed27c5f19eb15aa1fe3b75c39d0f62f2fa50c2))
- page tree builder ([#2992](https://github.com/vuejs/router/issues/2992)) ([ddf81d8](https://github.com/vuejs/router/commit/ddf81d8774007321e914e6472dfe3d90cfb89ca0))
- **vapor:** support SSR hydration in RouterView ([#2950](https://github.com/vuejs/router/issues/2950)) ([f545f0f](https://github.com/vuejs/router/commit/f545f0f2ea301456cd04a9c31e3082c9e1acf552))

### BREAKING CHANGES

- **data-loaders:** `@pinia/colada@^2.0.2` is required. `refetchOnMount`
  defaults to `false` in colada loaders.
- optional query params without a default include `null` in
  their type, unless the parser never returns it (e.g. `bool`). Optional
  `format: 'array'` query params without a default fall back to `get([])`
  instead of `undefined` when the parser throws, and their type no longer
  includes `| undefined`.

- A parser used with format: 'array' must return its empty value for []. If it throws, the route misses, even when the param is missing, unless it has a default. Basically, it should never throw for `[]`

- the default key for scroll restoration is now `entry.key + to.path + to.hash`
  instead of `to.path + to.hash`. A link to a visited page no longer
  restores its saved position. Use `key: to => to.path + to.hash` to share
  a position between all visits of a page.
- the second argument of `restore` is now a context
  object instead of the route. Use `context.to` instead of `to`.

## [5.6.1](https://github.com/vuejs/router/compare/v5.6.0...v5.6.1) (2026-12-02)

### Bug Fixes

- **guards:** skip in-component guards during SSR ([#2861](https://github.com/vuejs/router/issues/2861)) ([3ea73a4](https://github.com/vuejs/router/commit/3ea73a463b449ecb12a6550870c92fc59457906b))
- **unplugin:** decode segments in pascal case route names ([#2983](https://github.com/vuejs/router/issues/2983)) ([b58c17b](https://github.com/vuejs/router/commit/b58c17b95a6a528bf88a16004ea6ddb514f382d5))
- **unplugin:** unescape static parts of parsed paths ([#2981](https://github.com/vuejs/router/issues/2981)) ([4beb5b1](https://github.com/vuejs/router/commit/4beb5b1ddbbffe43aac4a16308253218a6d369cc))

### Features

- **experimental:** add trailingSlash to MatcherPatternPathStatic ([#2989](https://github.com/vuejs/router/issues/2989)) ([b69afde](https://github.com/vuejs/router/commit/b69afde15cbb83452386e0c4af2075cb27164901))
- **unplugin:** expose compilePathMatcher and comparePathScore ([#2982](https://github.com/vuejs/router/issues/2982)) ([007e21b](https://github.com/vuejs/router/commit/007e21b503517755441ff556b73ae2356d27cd56))

# [5.6.0](https://github.com/vuejs/router/compare/v5.5.3...v5.6.0) (2026-11-30)

- feat(data-loaders)!: define colada loaders with query options (#2973) ([ee3cf31](https://github.com/vuejs/router/commit/ee3cf31c78784d60272e5f597553d45479c392b9)), closes [#2973](https://github.com/vuejs/router/issues/2973)

### Code Refactoring

- data loaders rewrite ([#2962](https://github.com/vuejs/router/issues/2962)) ([db91777](https://github.com/vuejs/router/commit/db917774e29940e76b0df330693b6e10e215017d)), closes [#2684](https://github.com/vuejs/router/issues/2684)

### Features

- default caseSensitive to false and warn when unset ([#2972](https://github.com/vuejs/router/issues/2972)) ([c02b98a](https://github.com/vuejs/router/commit/c02b98a4e5f3f204ca5f533f517b7b8b724ef2a4))
- **unplugin:** add trailingSlash option ([#2968](https://github.com/vuejs/router/issues/2968)) ([140d407](https://github.com/vuejs/router/commit/140d4078940adee8b5950b2e674a245eedc4412f))
- warn about unmatched locations on navigation only ([#2974](https://github.com/vuejs/router/issues/2974)) ([279f3d5](https://github.com/vuejs/router/commit/279f3d5f23ab24f0f5e9eea554275034c12cf6bc))

### BREAKING CHANGES

- `defineColadaLoader()` now takes a function that returns Pinia Colada query options. Loader options (`lazy`, `server`, `errors`) move to the last argument. The `signal` passed to `query` is now the one from Pinia Colada. The navigation signal is in the second argument of the function.

  ```ts
  // before
  defineColadaLoader('/users/[id]', {
    key: to => ['users', to.params.id],
    query: (to, { signal }) => getUser(to.params.id, { signal }),
    staleTime: 10_000,
    lazy: true,
  })

  // after
  defineColadaLoader(
    '/users/[id]',
    to => ({
      key: ['users', to.params.id],
      query: ({ signal }) => getUser(to.params.id, { signal }),
      staleTime: 10_000,
    }),
    { lazy: true }
  )
  ```

- the `commit` option of data loaders has been removed.
  The `'immediate'` mode is gone and `'after-load'` is now the only
  behavior. Remove the option from `defineBasicLoader()` and
  `defineColadaLoader()` calls. The internal `DefineDataLoaderCommit`
  type no longer exists.

## [5.5.3](https://github.com/vuejs/router/compare/v5.5.2...v5.5.3) (2026-11-26)

### Bug Fixes

- default **VUE_OPTIONS_API** to true in the Node ESM entry ([#2966](https://github.com/vuejs/router/issues/2966)) ([7d18b23](https://github.com/vuejs/router/commit/7d18b2368e5aead9c9034406011b42edffb25be1))

### Features

- **experimental:** add caseSensitive option ([#2967](https://github.com/vuejs/router/issues/2967)) ([08ab48d](https://github.com/vuejs/router/commit/08ab48d6e2eac0858eb3c4b8a99c53a5444df661))

## [5.5.2](https://github.com/vuejs/router/compare/v5.5.1...v5.5.2) (2026-11-26)

- refactor(experimental)!: remove old NavigationResult ([1dc10db](https://github.com/vuejs/router/commit/1dc10db72acffa0366934a293050a1114e7f2807))

### Bug Fixes

- avoid runtime errors for warnings ([#2925](https://github.com/vuejs/router/issues/2925)) ([d61efff](https://github.com/vuejs/router/commit/d61efff3bb91e47dae97f80da981c1c4f9a152e5))
- **experimental:** call root onRouteRendered for the initial navigation in vapor ([#2954](https://github.com/vuejs/router/issues/2954)) ([e5959ab](https://github.com/vuejs/router/commit/e5959ab09ae27c31cb67a1d5d363567bcfcac610))
- **experimental:** capture browser scroll on native hash links ([#2929](https://github.com/vuejs/router/issues/2929)) ([d7f4784](https://github.com/vuejs/router/commit/d7f4784ea9f1a4e442592891015bddebc0ae5158))
- **experimental:** isolate data loader context between SSR requests ([#2961](https://github.com/vuejs/router/issues/2961)) ([c258a4e](https://github.com/vuejs/router/commit/c258a4e56ffbb3f2fdc39ac9fbaaae8e5ca077a9))
- **experimental:** keep slashes of splat params in sub segments ([#2951](https://github.com/vuejs/router/issues/2951)) ([b21b2e4](https://github.com/vuejs/router/commit/b21b2e41c0326775ee3f49db0b3fda3bf3ad3462))
- **experimental:** omit empty arrays from normalized queries ([#2908](https://github.com/vuejs/router/issues/2908)) ([a11c389](https://github.com/vuejs/router/commit/a11c3896056e4c2a9d7d5f8ff1b35df2869c7068))
- **experimental:** scroll again to the current hash with a router-link ([#2955](https://github.com/vuejs/router/issues/2955)) ([82b93d2](https://github.com/vuejs/router/commit/82b93d204c54052591c6c51f60e5561ae29bb144))
- **experimental:** support vapor components in scroll restoration ([#2953](https://github.com/vuejs/router/issues/2953)) ([6c77578](https://github.com/vuejs/router/commit/6c775782b3ffaff194b60c1ef3477271adb5b574))
- **experimental:** type missing query keys as undefined ([#2959](https://github.com/vuejs/router/issues/2959)) ([a13d167](https://github.com/vuejs/router/commit/a13d167d8a00f86573bcddcf93706b087e13263e))
- **history:** only notify memory history moves with the actual delta ([#2826](https://github.com/vuejs/router/issues/2826)) ([7b2cd86](https://github.com/vuejs/router/commit/7b2cd8644007914b783fab971e4589e935d39af6))
- **matcher:** keep inherited required param passed as null ([d9ffcf0](https://github.com/vuejs/router/commit/d9ffcf0f4ba21afa34e13b9b8136e165b8a76009))
- **matcher:** remove descendants of grouping records ([#2904](https://github.com/vuejs/router/issues/2904)) ([1fb1f53](https://github.com/vuejs/router/commit/1fb1f53acf4b2c10c1156f408d52939dbf857541))
- **matcher:** remove optional params passed as null or undefined ([#2900](https://github.com/vuejs/router/issues/2900)) ([33d9252](https://github.com/vuejs/router/commit/33d9252dd13dfd961528754de4f9876f240a0f38))
- **matcher:** throw for repeatable params that are not alone in their segment ([bfef54f](https://github.com/vuejs/router/commit/bfef54f68ecb20792dcbfd1a93d9006b63415237))
- **matcher:** use a diagnostic for repeatable params not alone in their segment ([#2952](https://github.com/vuejs/router/issues/2952)) ([e90f506](https://github.com/vuejs/router/commit/e90f506ce7bb2c192a64f5dd42928f871b2c5b33))
- optional params as sub-segments ([#2915](https://github.com/vuejs/router/issues/2915)) ([c80eaae](https://github.com/vuejs/router/commit/c80eaae79de593a7f17cf8aca472144edc66b959))
- **unplugin:** build the matcher from the definePage path override ([#2899](https://github.com/vuejs/router/issues/2899)) ([abd1b76](https://github.com/vuejs/router/commit/abd1b76535b9507f91a10101415aa4f336e568a1))
- **unplugin:** strip invalid characters from param names ([#2919](https://github.com/vuejs/router/issues/2919)) ([c2fefdf](https://github.com/vuejs/router/commit/c2fefdf09142178fe1be427abec8afd8ac67f9f2))

### Features

- **experimental:** normalize string locations with new URL ([#2932](https://github.com/vuejs/router/issues/2932)) ([d0343fa](https://github.com/vuejs/router/commit/d0343faf3716c6d0c137e0bff4fe05018ca7c029)), closes [#561](https://github.com/vuejs/router/issues/561)
- expose encoding helpers with _ prefix ([#2910](https://github.com/vuejs/router/issues/2910)) ([7d465db](https://github.com/vuejs/router/commit/7d465db97da3e20f37ec4d588c0a8957b6ba76d2))
- expose internal _parseURL and_stringifyURL ([#2912](https://github.com/vuejs/router/issues/2912)) ([d293d6d](https://github.com/vuejs/router/commit/d293d6d5260464ea800341b49a705c40031600f6))
- expose internal _stripBase helper ([#2911](https://github.com/vuejs/router/issues/2911)) ([6d76a8b](https://github.com/vuejs/router/commit/6d76a8b7b4c62538359a6855221cadc2ae89e20b))
- expose internal RouterLink click guard helper ([#2913](https://github.com/vuejs/router/issues/2913)) ([89b72fb](https://github.com/vuejs/router/commit/89b72fb19ab84e3def83ddd2e00b6dc9ef9cce0f))
- **types:** export RouterLinkSlotScope type ([#2917](https://github.com/vuejs/router/issues/2917)) ([2c73755](https://github.com/vuejs/router/commit/2c73755d2ad33ee9ef5b93fd182b1763fbaea663))
- vapor mode ([#2944](https://github.com/vuejs/router/issues/2944)) ([1a73ce0](https://github.com/vuejs/router/commit/1a73ce003f701cb358a1df30af82191234dc8a87))
- warn against invalid repeatable subsegments ([#2931](https://github.com/vuejs/router/issues/2931)) ([bde7f6a](https://github.com/vuejs/router/commit/bde7f6a551db5c1d51a6ee83b5eee2b545b394e1))

### BREAKING CHANGES

- **experimental:** outside of a `<RouterView>`, `onRouteRendered()` and
  `useScrollRestoration()` are no longer called for the initial navigation
  when the app is mounted after `router.isReady()`. Move
  `useScrollRestoration()` to a layout or page component inside a
  `<RouterView>`. If a component outside of a `<RouterView>` must handle the
  initial navigation, call the returned `scroll()` in `onMounted()`, or call
  your `onRouteRendered()` callback in `onMounted()` with
  `router.currentRoute.value`.
- replace usage of `new NavigationResult(to)` with
  `reroute(to)`

## [5.5.1](https://github.com/vuejs/router/compare/v5.5.0...v5.5.1) (2026-11-13)

- perf(experimental)!: avoid full stack traces for match misses ([3176a5c](https://github.com/vuejs/router/commit/3176a5c9bf5b19dad48ea77f70528abc37181b9a))

### Bug Fixes

- escape | in static path tokens ([#2897](https://github.com/vuejs/router/issues/2897)) ([36eee12](https://github.com/vuejs/router/commit/36eee1251cf35804e0e2bcda0da052c6ba11786f))
- **experimental:** display location on its own line in VUE_ROUTER_R0129 ([#2894](https://github.com/vuejs/router/issues/2894)) ([dacd36d](https://github.com/vuejs/router/commit/dacd36d8ef12c6cb38b45dfdb97dc711fdfc831e))
- **experimental:** resolve relative object locations against the current route ([#2890](https://github.com/vuejs/router/issues/2890)) ([ad70a67](https://github.com/vuejs/router/commit/ad70a67f9b118ddfb56ef39b68035153656cefe1))
- **history:** keep userinfo by using relative urls in pushState ([#2889](https://github.com/vuejs/router/issues/2889)) ([7e75407](https://github.com/vuejs/router/commit/7e754077893c41bb8afd322533ef8e2cd6fb5658))
- **matcher:** refine param separator matching ([#2898](https://github.com/vuejs/router/issues/2898)) ([6bdcf9a](https://github.com/vuejs/router/commit/6bdcf9aa8df016dcf4b0d6b8df323cc8b8be44aa))
- **unplugin:** read quoted keys in definePage() at build time ([#2860](https://github.com/vuejs/router/issues/2860)) ([9008820](https://github.com/vuejs/router/commit/900882050e6ddc718ba5fc9b5ba4a6b97f70c62c))

### Features

- **experimental:** add RouterLink and useLink for experimental_createRouter ([#2893](https://github.com/vuejs/router/issues/2893)) ([0b25603](https://github.com/vuejs/router/commit/0b25603efc418a5ae9414612152cbebdc4b4e36a))
- **experimental:** warn on relative object locations before the initial navigation ([#2895](https://github.com/vuejs/router/issues/2895)) ([5921aa2](https://github.com/vuejs/router/commit/5921aa2600797626ae7ca2b1ea9d2db35d4998ee))
- warn on repeatable params being passed as scalars ([#2879](https://github.com/vuejs/router/issues/2879)) ([16cf6a2](https://github.com/vuejs/router/commit/16cf6a2acce271256ad2b45811efeff038a7daa4))

### BREAKING CHANGES

- experimental router matchers now return `null` on a miss instead of throwing.

  This affects only users of `vue-router/experimental`:

  - `MatcherPattern.match()` (path, query, and hash) now returns `TParams | null`. Custom matchers should return `null` when they do not match. Throwing `miss()` from `match()` still works, but it is slower. Code that calls `match()` directly must handle `null`.
  - `MatchMiss` no longer extends `Error` and has no `name` or stack trace. Code that catches router errors and checks `instanceof Error` or `error.name === 'MatchMiss'` must check `instanceof MatchMiss` instead.
  - When a named location does not match, `resolve()` throws a `MatchMiss`. If a matcher or param parser throws a different error during a named resolve, the router no longer rethrows that error. It throws a `MatchMiss` instead. In development, the original error is logged as the cause (`VUE_ROUTER_R0123`). Make sure your param parsers do not throw unexpected errors, and call `miss()` to reject a value.

# [5.5.0](https://github.com/vuejs/router/compare/v5.4.0...v5.5.0) (2026-11-10)

### Bug Fixes

- avoid replaceState on pagehide if scrollRestoration is manual ([e9f34f6](https://github.com/vuejs/router/commit/e9f34f66e2de49cb1d60e64ae09524415f36566a)), closes [#2631](https://github.com/vuejs/router/issues/2631)
- **experimental:** compare query values element by element in R0123 ([e619138](https://github.com/vuejs/router/commit/e61913816b3e6b96996c1239391804b10c9a59b6))
- **experimental:** keep query value for params omitted from params ([cc734c0](https://github.com/vuejs/router/commit/cc734c022e4ec9fd06ccd35abd16d8242d27de90))
- **experimental:** match root paths with multiple optional params ([#2830](https://github.com/vuejs/router/issues/2830)) ([04016f6](https://github.com/vuejs/router/commit/04016f633d1470ea05ea63db3992259dce0639f4))
- **experimental:** remove query param set to undefined ([700deca](https://github.com/vuejs/router/commit/700deca88d4534e77ad730d25956533b1df56def))
- fallback to useId for vapor ([89bc719](https://github.com/vuejs/router/commit/89bc719ceb39e560272e0c9b5ab6a49d826d5319))
- keep non-object props when merging ([#2862](https://github.com/vuejs/router/issues/2862)) ([efa7188](https://github.com/vuejs/router/commit/efa7188510776dc31758835e9d21e99c93e4a629))
- **matcher:** avoid exponential backtracking on .* repeatable params ([#2819](https://github.com/vuejs/router/issues/2819)) ([42462bd](https://github.com/vuejs/router/commit/42462bd1925abd6f663474f996c5a85a6b301122))
- preserve named-view props and detect quoted props keys ([f6836fa](https://github.com/vuejs/router/commit/f6836faff23f9e61a06e2e9abbcf402f94cdf43c))
- **router-view:** handle pending async component roots in onRouteRendered ([#2856](https://github.com/vuejs/router/issues/2856)) ([c97c8c4](https://github.com/vuejs/router/commit/c97c8c40b0adcfe4df327aaa31f182b4f1f20f42)), closes [#2851](https://github.com/vuejs/router/issues/2851)
- **router-view:** useRoute() returns the route prop in descendants ([#2846](https://github.com/vuejs/router/issues/2846)) ([11baa8e](https://github.com/vuejs/router/commit/11baa8e5afac28ab4ea653519619bf467fad5257)), closes [#2673](https://github.com/vuejs/router/issues/2673) [#1478](https://github.com/vuejs/router/issues/1478)
- **scroll-restoration:** overwrite parent capture and restore ([cb7714f](https://github.com/vuejs/router/commit/cb7714fe94d5a6d8d35cd1d1c0700b2b821fd947))
- **scroll-restoration:** reserve keys for pending async pages ([35cf5e3](https://github.com/vuejs/router/commit/35cf5e3579cedb6c02ce1f4f2402d5cc681a257b))
- **scroll-restoration:** restore position after native hash links ([57304c7](https://github.com/vuejs/router/commit/57304c7531c1ec6afcf47dbd8399acf0da4cf94e))
- **scroll:** ignore invalid scroll positions in sessionStorage ([101f579](https://github.com/vuejs/router/commit/101f5797c55a6c5a778d8d9a34dea4bc3dbd1a00))
- **scroll:** keep scroll positions in memory when sessionStorage fails ([3ffae5c](https://github.com/vuejs/router/commit/3ffae5c203f82d23bb0da88ab9acf62bef61fdb5))
- **scroll:** save scroll positions in sessionStorage instead of history.state ([baa5f6f](https://github.com/vuejs/router/commit/baa5f6f880af525dafca008cdc399e709b8791d2))
- **types:** accept classic parseQuery in RouterOptions ([#2848](https://github.com/vuejs/router/issues/2848)) ([6ef7a31](https://github.com/vuejs/router/commit/6ef7a313a1f6838208970416ac7a745c99e22a56))
- **types:** add hotUpdateCallback to auto-resolver handleHotUpdate ([#2836](https://github.com/vuejs/router/issues/2836)) ([0729ce7](https://github.com/vuejs/router/commit/0729ce7298ad11b011378f439a506fc78bbce491))
- **types:** allow undefined on push for query params with default ([0c74cb5](https://github.com/vuejs/router/commit/0c74cb5095ab56cbe4637b91eb4955571b345d97))
- **unplugin:** keep aliased named imports in definePage extraction ([#2832](https://github.com/vuejs/router/issues/2832)) ([6dec1f4](https://github.com/vuejs/router/commit/6dec1f44ded2bdaa1ad97dba9f0a0d39d3973c9a))
- **unplugin:** reload pages with stale route props ([f0563ae](https://github.com/vuejs/router/commit/f0563ae67c73794daf6c3ffc62766511e01af500))
- **unplugin:** support definePage with webpack and rspack ([#2829](https://github.com/vuejs/router/issues/2829)) ([8c91f98](https://github.com/vuejs/router/commit/8c91f980bd7294bac30c368ba650fe93f1e8610a)), closes [posva/unplugin-vue-router#531](https://github.com/posva/unplugin-vue-router/issues/531)

### Features

- **experimental:** customize scroll restoration capture listeners ([062fa6d](https://github.com/vuejs/router/commit/062fa6d3a33f65a941bebdd10ea55a9259488ace))
- **experimental:** export default scroll capture listener setup ([ce33787](https://github.com/vuejs/router/commit/ce3378720daf153f721ea4a6dfbebf7c74c0e091))
- **experimental:** support type safe route record props ([f7f8f9f](https://github.com/vuejs/router/commit/f7f8f9fcedc4f52d85c6738c3e0218c3eeeca995))
- **scroll-restoration:** make capture triggers configurable ([607f25d](https://github.com/vuejs/router/commit/607f25d8ae06317f4e61b0a6003bb39ad765cbdc))
- **unplugin:** declare route params in defineProps() with definePage props true ([b659eaf](https://github.com/vuejs/router/commit/b659eaf70b6afe674bee6187da90f7713c28db9b))
- **volar:** add typedDefineProps option to sfc-typed-router ([bc40984](https://github.com/vuejs/router/commit/bc40984183d6d53aad7c3fd825e045280e700b34))
- **volar:** type defineProps() with route params when definePage props is true ([ca85aae](https://github.com/vuejs/router/commit/ca85aaef3adec46f2dad1c5f6f95d016dd17dd14))
- warn on colliding query with params ([57a2057](https://github.com/vuejs/router/commit/57a205713470c4396f2b3d68d2313c3be9c11a5b))

### Performance Improvements

- strip build-time definePage properties ([6202f11](https://github.com/vuejs/router/commit/6202f111c701f08d4560f04839980e547ea8c9ed))
- **unplugin:** watch page files only in dev server ([e407f0d](https://github.com/vuejs/router/commit/e407f0d2213ecf9aeb2487c6d8db1ec35e3ba29b))

# [5.4.0](https://github.com/vuejs/router/compare/v5.3.1...v5.4.0) (2026-10-07)

- feat(experimental)!: normalize query values to arrays (#2824) ([f1fbc06](https://github.com/vuejs/router/commit/f1fbc067e489aa310c1ea028c48bcffa4f024b76)), closes [#2824](https://github.com/vuejs/router/issues/2824)

### Bug Fixes

- **experimental:** align hash parameter parsing with queries ([cf25179](https://github.com/vuejs/router/commit/cf25179f3e3e14a7cea46802e8e51d9bd4a70b47))
- **experimental:** disallow required with a default for query params ([f60e9e3](https://github.com/vuejs/router/commit/f60e9e37a95b45bf65594667e36913fff1e82088))
- **experimental:** do not inherit params, query, or hash on redirects ([02a9265](https://github.com/vuejs/router/commit/02a92656346b574d11f67545d5f2fb3d09bcdf9f))
- **experimental:** exclude defaults from required hash params ([346e2cd](https://github.com/vuejs/router/commit/346e2cde82e6849f23229fd44f476cc463d08880))
- **experimental:** keep declared case of static prefix in MatcherPatternPathStar.build() ([#2798](https://github.com/vuejs/router/issues/2798)) ([4dc6bfa](https://github.com/vuejs/router/commit/4dc6bfa165491877f98434036deaf000e1583aed))
- **experimental:** keep last hash param instead of throwing ([d1e8ac1](https://github.com/vuejs/router/commit/d1e8ac174d274ebfbda693116ecd1fb0749cfe47))
- **experimental:** make hash params optional and nullable ([d9a4ceb](https://github.com/vuejs/router/commit/d9a4ceb056e48cc6f19f95ed46328a6ed59a3541))
- **experimental:** make query params with a default optional on push ([fb604ea](https://github.com/vuejs/router/commit/fb604ea61b37510ab71d95fd451bd28a2cc1b76b))
- **history:** invalidate obsolete scroll positions ([#2814](https://github.com/vuejs/router/issues/2814)) ([071f196](https://github.com/vuejs/router/commit/071f1969be1348e797a55d0d8afb72b8068154dc))
- resolve experimental guard redirects against target on history navigation ([2c5fbd6](https://github.com/vuejs/router/commit/2c5fbd6308d1091105531769da2e7b598aa9dfce))
- **unplugin:** keep hex character codes in param segments regexp ([#2811](https://github.com/vuejs/router/issues/2811)) ([07663eb](https://github.com/vuejs/router/commit/07663eb6be6b44c9f65b1b0ea2caaffc25bf1431))
- **unplugin:** sanitize named view in definePage import ([#2809](https://github.com/vuejs/router/issues/2809)) ([0711dff](https://github.com/vuejs/router/commit/0711dff9e2abf50d84db3276fe9bda0c5e84c879))

### Features

- accept a prebuilt matcher in `createRouter` ([#2804](https://github.com/vuejs/router/issues/2804)) ([9de967f](https://github.com/vuejs/router/commit/9de967f46ca4d39a962880684eee0a09d5d175e4))
- diagnose experimental beforeEnter migration ([b695cd0](https://github.com/vuejs/router/commit/b695cd0f7f61585527d166d36a68da6a0bf1d351))
- **experimental:** allow custom regexp for path params in definePage ([#2822](https://github.com/vuejs/router/issues/2822)) ([3a192ad](https://github.com/vuejs/router/commit/3a192ad18119ab636491af074448c4611e7de50f))
- **experimental:** configure required and default hash params ([cef5cfa](https://github.com/vuejs/router/commit/cef5cfae42c87078a87f2f8939908a07fad505b3))
- **experimental:** extract hash params with definePage ([dbf2d9e](https://github.com/vuejs/router/commit/dbf2d9e22f27826d9884929dbcad0d7bffa582bf))
- **experimental:** never decode the hash, protect-only encoding ([#2760](https://github.com/vuejs/router/issues/2760)) ([aca2c83](https://github.com/vuejs/router/commit/aca2c83a5088cdfcaf153bf088dcf28e5b29c84f))
- **experimental:** warn about legacy optional param removal ([#2818](https://github.com/vuejs/router/issues/2818)) ([c2f92a4](https://github.com/vuejs/router/commit/c2f92a4dd7c10bbd7a7414d866c61bbb7345c972))
- **router:** restore hashes and top by default ([7c3851f](https://github.com/vuejs/router/commit/7c3851f830e461720cd5ab63caac1ce3b513a5bc))
- useScrollRestoration and onRouteRendered ([#2805](https://github.com/vuejs/router/issues/2805)) ([e3dde5e](https://github.com/vuejs/router/commit/e3dde5eb545a81c4a3425bc3b635ff7fd89b6448))

### Performance Improvements

- **unplugin:** cache merged route overrides ([#2821](https://github.com/vuejs/router/issues/2821)) ([732b723](https://github.com/vuejs/router/commit/732b723e670065f76c69f782cc2c4ec0f3eb4d50))

### BREAKING CHANGES

- in the new experimental router, all query values are arrays by default, to simplify type checks. Using param parsers still allow to extract one single value and are unchanged

## [5.3.1](https://github.com/vuejs/router/compare/v5.3.0...v5.3.1) (2026-09-02)

### Bug Fixes

- **experimental:** handle non-string params for isActive ([92cfd6f](https://github.com/vuejs/router/commit/92cfd6f4f3dd529376704eb3b8575309d2418317))

# [5.3.0](https://github.com/vuejs/router/compare/v5.2.0...v5.3.0) (2026-08-27)

### Bug Fixes

- **history:** remove visibilitychange listener to prevent focus steal in Edge ([#2704](https://github.com/vuejs/router/issues/2704)) ([17b5861](https://github.com/vuejs/router/commit/17b586117489b304f75054015a0bd62d9d9a1fce))
- **router:** skip scroll saving for unknown pop direction (fix [#1431](https://github.com/vuejs/router/issues/1431)) ([#2780](https://github.com/vuejs/router/issues/2780)) ([2315047](https://github.com/vuejs/router/commit/231504721166d842e693f0a82e298ea2cc197dc0))
- **types:** allow unsetting a route name with `false` in `EditableTreeNode` ([#2752](https://github.com/vuejs/router/issues/2752)) ([8e2e145](https://github.com/vuejs/router/commit/8e2e1459376e17bbc9813a1c4fdc1c14ac0f9bb9))
- **unplugin:** generate param types from override paths and stop inheritance on absolute overrides ([#2646](https://github.com/vuejs/router/issues/2646)) ([67babd4](https://github.com/vuejs/router/commit/67babd4840ea6ec5d0e90fd3d884042161919fdb))
- **unplugin:** report unnamed params once per route ([5205881](https://github.com/vuejs/router/commit/5205881adafbdf5abbe06d06b5bb10ebc7d9ada8))
- **unplugin:** skip unnamed params in generated route types ([c694ec4](https://github.com/vuejs/router/commit/c694ec446f690c80744fd162f1670be806a36ce5))
- **unplugin:** sort and dedupe params in generated types ([a25fa87](https://github.com/vuejs/router/commit/a25fa87c3e3311cfa49c14cbdec3b83b0a92782b))

### Features

- prevent race condition dev-only error ([#2789](https://github.com/vuejs/router/issues/2789)) ([d2b87d5](https://github.com/vuejs/router/commit/d2b87d59d6275f5ac71b4aeb5224e4adf3349347))
- **scroll:** skip scroll computation based on history.scrollRestoration ([033f1c7](https://github.com/vuejs/router/commit/033f1c7d9dae3e58e26a8fe24f20ff832407b914)), closes [#2393](https://github.com/vuejs/router/issues/2393)
- **unplugin:** don't crash on duplicate definePage() calls ([#2753](https://github.com/vuejs/router/issues/2753)) ([686bf9e](https://github.com/vuejs/router/commit/686bf9e7e84b083dec151ca09bbe77bcef3034f4))
- **volar:** narrow `typeof useRoute` in a type context ([#2759](https://github.com/vuejs/router/issues/2759)) ([7a4c8ea](https://github.com/vuejs/router/commit/7a4c8ea83517aa66c09c98494aaac59b5e2e5da1))

### Performance Improvements

- avoid depending on the current route to resolve absolute locations ([9b7e3ee](https://github.com/vuejs/router/commit/9b7e3ee4e138019fbfc74f67a04c6ffaa8b23f8c))
- **experimental:** avoid tracking currentRoute in absolute string locations ([084fcfc](https://github.com/vuejs/router/commit/084fcfcb4e1ec1f54bd38527b08c36fba7321809))
- replace `json5` and `yaml` with `confbox` ([#2769](https://github.com/vuejs/router/issues/2769)) ([aab2876](https://github.com/vuejs/router/commit/aab2876e2703318024e02e03d15713191f2f95db))

# [5.2.0](https://github.com/vuejs/router/compare/v5.1.0...v5.2.0) (2026-07-15)

### Bug Fixes

- allow pinia 4 ([1653533](https://github.com/vuejs/router/commit/165353372281f121dbfbe70479ffb5de2be4b4eb))
- **scroll:** ignore stale async scrollBehavior results ([#2730](https://github.com/vuejs/router/issues/2730)) ([303dfe1](https://github.com/vuejs/router/commit/303dfe1974a164523ea268f6a608a04aca15a877))
- **unplugin:** reject invalid hex digits in [x+hh] character codes ([#2744](https://github.com/vuejs/router/issues/2744)) ([4d96741](https://github.com/vuejs/router/commit/4d96741167d3d4cd25d447e218c3f56ac51348d2))

### Features

- add helpful diagnostics ([#2737](https://github.com/vuejs/router/issues/2737)) ([628fe18](https://github.com/vuejs/router/commit/628fe18af2ee49b6ac59ba1f72ccce1628c2fe7f))

# [5.1.0](https://github.com/vuejs/router/compare/v5.0.7...v5.1.0) (2026-05-28)

### Bug Fixes

- allow undefined values for params in query ([4726e2b](https://github.com/vuejs/router/commit/4726e2b642cf846694cf53076809c53cc9dda907))
- avoid importing unused param parsers ([41c00e7](https://github.com/vuejs/router/commit/41c00e7c7c716cc9ac4cc572a2717e9ea9fafede))
- detect not set format ([aa89e2e](https://github.com/vuejs/router/commit/aa89e2ee07af714aaf4dd160f70e1ac436f46833))
- deterministic param parser types order ([bf0fc9b](https://github.com/vuejs/router/commit/bf0fc9b60552966f5ad2bbe5d9250cc18d1e9123))
- **experimental:** repeatable params in subsegments ([846640e](https://github.com/vuejs/router/commit/846640e4b50030223ca909b4f1f6d8179b833c1d))
- filter invalid query params without failing to match ([db7178a](https://github.com/vuejs/router/commit/db7178a5945dac0d281b7651388b15994bbc8655))
- fix auto import fixes and make experimental esm only ([db3a6b3](https://github.com/vuejs/router/commit/db3a6b376e26cdf8dad501d6f2cac01891f7e481))
- **types:** add vite as optional peer dependency ([#2712](https://github.com/vuejs/router/issues/2712)) ([facbf6b](https://github.com/vuejs/router/commit/facbf6b1457fb4a754639748d02877881faffd55))

### Code Refactoring

- **experimental:** remove defineQueryParamParser and definePathParamParser ([315cc09](https://github.com/vuejs/router/commit/315cc09e6779615434186272503aba71684f7bc4))

### Features

- allow overriding the global Router type ([1cd93b3](https://github.com/vuejs/router/commit/1cd93b33b19209d486d852aedf7012b005dfe713))
- allow string as a param parser for convenience ([be37b79](https://github.com/vuejs/router/commit/be37b79841437cd356adeb94bc62aa975ca31438))
- emit runtime warning for invalid format in query params ([8259a09](https://github.com/vuejs/router/commit/8259a09c93f41bc152edb75869181b7f6704b35a))
- force array type raw param parsers ([7a68b87](https://github.com/vuejs/router/commit/7a68b87c9ea18f870f7233c178cd9a8870c02f7c))
- override useRouter() return with experimental types config ([39a344f](https://github.com/vuejs/router/commit/39a344f7b14525d5c607a6e17b671e7e32f9930c))
- strict type for definePage param default ([0ae10cd](https://github.com/vuejs/router/commit/0ae10cdd5f14b1689a5e0f65856df93f4a000525))
- support raw param parsers ([eadec55](https://github.com/vuejs/router/commit/eadec558824d9536ada998147acc652b4329af5c))
- typed definePage params.path ([#2716](https://github.com/vuejs/router/issues/2716)) ([d65de74](https://github.com/vuejs/router/commit/d65de7494cf844d8abceab67741bf60e962535ed))

### BREAKING CHANGES

- **experimental:** these are now replaced by `defineParamParser` and
  `defineParamParserRaw`. They should cover more use cases in a more
  intuitive way. Feedback is welcome. See
  <https://router.vuejs.org/experimental/param-parsers.html>

## [5.0.7](https://github.com/vuejs/router/compare/v5.0.6...v5.0.7) (2026-05-13)

### Bug Fixes

- **matcher:** finalize param token before processing escaped colon ([#2654](https://github.com/vuejs/router/issues/2654)) ([20521b0](https://github.com/vuejs/router/commit/20521b033352223f898cdb17505c520a5646e812))
- **query:** use Object.create(null) to prevent prototype pollution ([#2661](https://github.com/vuejs/router/issues/2661)) ([be88c75](https://github.com/vuejs/router/commit/be88c75600d1ccdf180f16c3752b8f37ae9e94c6))
- **resolve:** omit empty optional params from resolved params ([#2434](https://github.com/vuejs/router/issues/2434)) ([1ef0964](https://github.com/vuejs/router/commit/1ef09646f772c9275252f70906f50c8fbf28c6af)), closes [#2419](https://github.com/vuejs/router/issues/2419)
- **types:** wire RouteNamedMap via generated routes.d.ts ([#2700](https://github.com/vuejs/router/issues/2700)) ([aef9941](https://github.com/vuejs/router/commit/aef994156f0fc34a9030091ffa2be2f726afdd3e))
- **unplugin:** apply definePage path-param parser overrides ([#2699](https://github.com/vuejs/router/issues/2699)) ([c807486](https://github.com/vuejs/router/commit/c807486263576b21b7f3806e8b08173e5558b8ac))
- **unplugin:** Avoid generating empty routes ([#2642](https://github.com/vuejs/router/issues/2642)) ([10a8b77](https://github.com/vuejs/router/commit/10a8b773eecaa7facfb9291fc01a86d2506479b0))
- **volar:** drop runtime `@vue/language-core` import ([#2710](https://github.com/vuejs/router/issues/2710)) ([8af50c9](https://github.com/vuejs/router/commit/8af50c9ccdddbcd51778414b310408aeaa48eda7))

### Code Refactoring

- **param-parsers:** simplify defineParamParser ([641200a](https://github.com/vuejs/router/commit/641200a6ddddf4a0c4e713bf6259f318e8ed0d30))

### Features

- make `defineParamParser()` more intuitive ([8715b21](https://github.com/vuejs/router/commit/8715b2115f5f1ad850186ce0857f9322ea509966))
- **matcher:** hint at `params: {}` workaround in discarded params warning ([#2689](https://github.com/vuejs/router/issues/2689)) ([c2b13c6](https://github.com/vuejs/router/commit/c2b13c61605798321086b62bbd4fb14fca6fe7df)), closes [#1617](https://github.com/vuejs/router/issues/1617)
- **param-parsers:** add include/exclude options ([91cdec3](https://github.com/vuejs/router/commit/91cdec3b05b046c10daefd4beed5fa35ea69374c)), closes [#2706](https://github.com/vuejs/router/issues/2706)
- upgrade `@vue/devtools-api` ([87c3aff](https://github.com/vuejs/router/commit/87c3affe5c76697b49e468201a6a9244772cab90))

### BREAKING CHANGES

- **param-parsers:** the new experimental `defineParamParser()` is simpler and
  internally handles arrays and nullish values, simplifying the writing of param
  parsers:

  ```ts
  export const parser = defineParamParser<Date>({
    get: value => {
      const asDate = new Date(value)
      if (Number.isNaN(asDate.getTime())) {
        miss(`Invalid date: "${value}"`)
      }

      return asDate
    },
    set: value => value.toISOString(),
  })
  ```

  Setting the first type param (here `Date`) is all you need now.

## [5.0.6](https://github.com/vuejs/router/compare/v5.0.5...v5.0.6) (2026-04-22)

### Bug Fixes

- missing closing quote in generated import ([#2688](https://github.com/vuejs/router/issues/2688)) ([32f78c7](https://github.com/vuejs/router/commit/32f78c77782baf4500c5e710ee4c16a180551c19)), closes [#2687](https://github.com/vuejs/router/issues/2687)

## [5.0.5](https://github.com/vuejs/router/compare/v5.0.4...v5.0.5) (2026-04-22)

### Bug Fixes

- avoid double decoding hash on string location ([1578c9e](https://github.com/vuejs/router/commit/1578c9e92f7411739dc697463e4ec1633e43ff31)), closes [#2685](https://github.com/vuejs/router/issues/2685)
- track definePage imports per-file to fix named view race condition ([11191bc](https://github.com/vuejs/router/commit/11191bca938b538fd9963ad4ba0fdfbd6142bacb)), closes [#2670](https://github.com/vuejs/router/issues/2670)

### Features

- enable standard schema param parsers ([ea8e3e2](https://github.com/vuejs/router/commit/ea8e3e216d8b6daaace531db369ec49c0e884721))
- normalize param parsers once ([480877c](https://github.com/vuejs/router/commit/480877cc181d776c8ca524f486fbb49ee9e60141))

## [5.0.4](https://github.com/vuejs/router/compare/v5.0.3...v5.0.4) (2026-03-19)

### Bug Fixes

- allow pushing to auto routes ([47f0334](https://github.com/vuejs/router/commit/47f0334b7d92217318e43914c2718551ebcd5747)), closes [#2656](https://github.com/vuejs/router/issues/2656)
- avoid false duplicate route warning for named views ([72012ab](https://github.com/vuejs/router/commit/72012ab023ee13cc547418d09bed3fc0ebb23248)), closes [#2648](https://github.com/vuejs/router/issues/2648)
- avoid iterator helpers for Node 20 compat ([#2635](https://github.com/vuejs/router/issues/2635)) ([4713069](https://github.com/vuejs/router/commit/4713069dc673af5fb5095fa0eee36569e735c0bc)), closes [#2633](https://github.com/vuejs/router/issues/2633)
- escape backslahes in string literals ([71fdbf3](https://github.com/vuejs/router/commit/71fdbf366aa54ac3f97f953f0e26e69970e1cb42)), closes [#2640](https://github.com/vuejs/router/issues/2640)
- **loaders:** restore context in sequential awaits ([fce5d1e](https://github.com/vuejs/router/commit/fce5d1e3b805509832feb259e8ee420a2ef6089e)), closes [#2652](https://github.com/vuejs/router/issues/2652)

## [5.0.3](https://github.com/vuejs/router/compare/v5.0.2...v5.0.3) (2026-02-19)

- refactor(experimental)!: remove selectNavigationResult ([9e88aed](https://github.com/vuejs/router/commit/9e88aed4257865c297dc854ad3b9dcf5404459d8))
- refactor(experimental)!: make miss() throw internally and return never ([077e174](https://github.com/vuejs/router/commit/077e1740610d4436fa84dc87465c0fad00ead841))

### Bug Fixes

- avoid non matchable routes in auto-routes ([4864903](https://github.com/vuejs/router/commit/4864903000afb5b237376e61e555ab93be9e7b20))
- avoid route entry in map for \_parent ([1dfccf8](https://github.com/vuejs/router/commit/1dfccf828bfa1c29bab3479be084bc1784343af3))
- cleanup old route overrides ([b28a71e](https://github.com/vuejs/router/commit/b28a71e2602dcad8c1720eb7d44392362daef05a))
- correct route ordering for group nodes with inflated scores ([515f484](https://github.com/vuejs/router/commit/515f4843e51fcb701fc0155788f03e308d614c47))
- **experimental:** resolve TS errors in resolver/router type hierarchy ([a86f1f3](https://github.com/vuejs/router/commit/a86f1f3a97c6b959779cbe5b7456253fc1da9f35))
- handle nested groups ([4a4bed9](https://github.com/vuejs/router/commit/4a4bed944bddce25effa6453b13ab79ac55885a5))
- handle quotes in d.ts ([d776470](https://github.com/vuejs/router/commit/d7764700f190c990ac89d3b85bcad784b60813b3))
- remove name from \_parent.vue files ([6e8f1a1](https://github.com/vuejs/router/commit/6e8f1a113d78905c0bc74b27d7bb2e0e362a78ea))
- stable route ordering for group folders with same path ([1db9467](https://github.com/vuejs/router/commit/1db9467cc3d963ae97cf2df4ab63b26390aa617d))
- **types:** relax RouteMapGeneric constraint for interface-based RouteNamedMap ([#2624](https://github.com/vuejs/router/issues/2624)) ([cdf7b44](https://github.com/vuejs/router/commit/cdf7b4423f5c589afba5083bd82c6a0522311705))
- **volar:** use `ts.getTokenPosOfNode` instead of `node.getStart` ([#2630](https://github.com/vuejs/router/issues/2630)) ([0b0504b](https://github.com/vuejs/router/commit/0b0504bd65a1b946e68dfb1c92bfe44f48a956cf))

### Features

- add deprecation warning for next() callback in navigation guards ([797f55d](https://github.com/vuejs/router/commit/797f55de909bc6bd51a033bb0acaa118bb083fee))
- deprecate new NavigationResult(to) in favor of reroute(to) ([382e34b](https://github.com/vuejs/router/commit/382e34b41e4eea1c90b1e1cd0f049352b6d24e7d))
- display aliases in logs ([7aa607f](https://github.com/vuejs/router/commit/7aa607fc6f74795befffeb1107fed7fc5fb8c0f9))
- **experimental:** generate aliases from override in resolver ([a00ac35](https://github.com/vuejs/router/commit/a00ac355a234cfd585b4c2533a222733bd326593))
- **experimental:** handle aliasOf in resolvers ([8fe453c](https://github.com/vuejs/router/commit/8fe453c90fad2f3053d9ea0c8d3189ef2e2cd973))
- **experimental:** warn against non absolute aliases ([476c669](https://github.com/vuejs/router/commit/476c66974f31766978bf5c8b9e4aac3b1f1ffc5e))
- extract alias from definePage ([835df1f](https://github.com/vuejs/router/commit/835df1ffee1d465bc20318f1b2dd874a7f1f9e1f))
- set \_parent as non matchable by default ([8f91c99](https://github.com/vuejs/router/commit/8f91c99f044d024a35d5ccde95f37cebee1f67c6))
- support \_parent in nested folders ([0a37f47](https://github.com/vuejs/router/commit/0a37f47471a847d0e64070c74e66937a503e88d9))
- use type module ([dc9ffe8](https://github.com/vuejs/router/commit/dc9ffe81f271edf399dd4527c399918208815f65))
- warn on \_parent conflict ([182fe03](https://github.com/vuejs/router/commit/182fe03ada479f009949c77776ae904b35e3d181))
- warn on conflicting components for routes ([34aceb9](https://github.com/vuejs/router/commit/34aceb98cd7de07340e0735b74d76195c5138284))

### Performance Improvements

- avoid merging empty object in record ([4213eb6](https://github.com/vuejs/router/commit/4213eb665e52695cdad531d543c942cb35e6ccaa))

### BREAKING CHANGES

- Remove the selectNavigationResult option and NAVIGATION_RESULTS_KEY since reroute() now throws immediately, making the collection and selection of navigation results unnecessary.
- `miss()` now throws the `MatchMiss` error internally instead of returning it. If you were using `throw miss()`, replace it with just `miss()`. This change prevents silently swallowing misses when forgetting to `throw` and hides the fact that this is implemented through a class, making it an implementation detail. **Most users won't be affected as this only impacts custom matchers using the experimental route resolver API. Also renames `MatchMiss` export to `_MatchMiss` (internal).**

## [5.0.2](https://github.com/vuejs/router/compare/v5.0.1...v5.0.2) (2026-02-02)

### Bug Fixes

- loose version check @pinia/colada ([90e4bb8](https://github.com/vuejs/router/commit/90e4bb804cc9e9e50e4cd58a3fbd06d3e49b8e2d))
- remove devtools from iife build ([58c033c](https://github.com/vuejs/router/commit/58c033c0e89707efb9cf1d6131b174f2eba7f57c)), closes [#2608](https://github.com/vuejs/router/issues/2608)
- **volar:** empty options ([022758a](https://github.com/vuejs/router/commit/022758a79bf7675e335eaab37ffe2c7bbb81c8e1)), closes [#2609](https://github.com/vuejs/router/issues/2609)

## [5.0.1](https://github.com/vuejs/router/compare/v5.0.0...v5.0.1) (2026-01-30)

### Bug Fixes

- **volar:** make typed plugin work with vue-tsc ([#2607](https://github.com/vuejs/router/issues/2607)) ([7845e32](https://github.com/vuejs/router/commit/7845e327f3786bd3b3f9574c24b0a2a048e8c9f1))

# [5.0.0](https://github.com/vuejs/router/compare/v4.6.4...v5.0.0) (2026-01-29)

Vue Router 5 merges [unplugin-vue-router](https://uvr.esm.is) into the core package. See [the migration guide](https://router.vuejs.org/guide/migration/v4-to-v5.html) for instructions on how to upgrade from unplugin-vue-router to Vue Router 5.

### Bug Fixes

- trigger navigation guards when keep-alive component is reactivated for different route ([#2604](https://github.com/vuejs/router/issues/2604)) ([c7735d3](https://github.com/vuejs/router/commit/c7735d30963617e8e096d1b241d86fd7869c6c3b)), closes [#2601](https://github.com/vuejs/router/issues/2601)

# [5.0.0-beta.2](https://github.com/vuejs/router/compare/v5.0.0-beta.1...v5.0.0-beta.2) (2026-01-26)

### Bug Fixes

- **volar:** upgrade config read ([73398a7](https://github.com/vuejs/router/commit/73398a7b9fd363dbab0b2b3e8e56aaf5d359a6c4))

# [5.0.0-beta.1](https://github.com/vuejs/router/compare/v5.0.0-beta.0...v5.0.0-beta.1) (2026-01-22)

- fix(experimental)!: query params are optional by default ([7f00038](https://github.com/vuejs/router/commit/7f00038b50887d668314505e9f0540d620812747))

### BREAKING CHANGES

- Pass `required: true` to their query params definition to make them required and _miss a match_ if not provided in a location.

# [5.0.0-beta.0](https://github.com/vuejs/router/compare/v4.6.4...v5.0.0-beta.0) (2026-01-19)

Vue Router 5 merges [unplugin-vue-router](https://uvr.esm.is) into the core package. It has no breaking changes itself, so you should be able to upgrade it no matter if you use unplugin-vue-router or Vue Router 4 without file-based routing, and everything should just work. If not, please open an issue!

> [!NOTE]
> If you are not using unplugin-vue-router, there are no breaking changes affecting you

---

## Migrating from unplugin-vue-router

If you're already using `unplugin-vue-router`, migration is mostly import changes.

### Migration Checklist (unplugin-vue-router)

This is the TLDR version of the steps below:

- [ ] Remove `unplugin-vue-router` dependency
- [ ] Update `vue-router` to v5
- [ ] Change plugin import: `unplugin-vue-router/vite` → `vue-router/vite`
- [ ] Change data loader imports: `unplugin-vue-router/data-loaders/*` → `vue-router/experimental`
- [ ] Change utility imports: `unplugin-vue-router` → `vue-router/unplugin`
- [ ] Change Volar plugins: `unplugin-vue-router/volar/*` → `vue-router/volar/*`
- [ ] Remove `unplugin-vue-router/client` from tsconfig / env.d.ts

### 1. Update Dependencies

```bash
pnpm remove unplugin-vue-router
pnpm update vue-router@5
```

### 2. Update Imports

**Vite plugin:**

```ts
// Before
import VueRouter from 'unplugin-vue-router/vite'

// After
import VueRouter from 'vue-router/vite'
```

Other build tools (Webpack, Rollup, esbuild) import from `vue-router/unplugin`:

```ts
import VueRouter from 'vue-router/unplugin'

VueRouter.webpack({/* ... */})
VueRouter.rollup({/* ... */})
// etc.
```

**Data loaders:**

```ts
// Before
import { defineBasicLoader } from 'unplugin-vue-router/data-loaders/basic'
import { defineColadaLoader } from 'unplugin-vue-router/data-loaders/pinia-colada'
import { DataLoaderPlugin } from 'unplugin-vue-router/data-loaders'

// After
import { defineBasicLoader, DataLoaderPlugin } from 'vue-router/experimental'
import { defineColadaLoader } from 'vue-router/experimental/pinia-colada'
```

**Unplugin utilities (for custom integrations):**

```ts
// Before
import {
  VueRouterAutoImports,
  EditableTreeNode,
  createTreeNodeValue,
  createRoutesContext,
  getFileBasedRouteName,
  getPascalCaseRouteName,
} from 'unplugin-vue-router'

// After
import {
  VueRouterAutoImports,
  EditableTreeNode,
  createTreeNodeValue,
  createRoutesContext,
  getFileBasedRouteName,
  getPascalCaseRouteName,
} from 'vue-router/unplugin'
```

**Types:**

```ts
// Before
import type { Options, EditableTreeNode } from 'unplugin-vue-router'

// After
import type { Options, EditableTreeNode } from 'vue-router/unplugin'
```

**Volar plugins:**

```jsonc
// Before (tsconfig.json)
{
  "compilerOptions": {
    // needed for the volar plugin
    "rootDir": "."
  },
  "vueCompilerOptions": {
    "plugins": [
      "unplugin-vue-router/volar/sfc-typed-router",
      "unplugin-vue-router/volar/sfc-route-blocks"
    ]
  }
}

// After
{
  "compilerOptions": {
    // needed for the volar plugin
    "rootDir": "."
  },
  "vueCompilerOptions": {
    "plugins": [
      "vue-router/volar/sfc-typed-router",
      "vue-router/volar/sfc-route-blocks"
    ]
  }
}
```

These enable automatic typing `useRoute()` when using file-based routing:

```vue
<!-- src/pages/users/[id].vue -->
<script setup lang="ts">
// Before: had to pass route name for typing
const route = useRoute('/users/[id]')

// After: automatically typed based on file location!
const route = useRoute()
route.params.id // ✅ typed as string
</script>

<template>
  <!-- $route is also automatically typed -->
  <p>User ID: {{ $route.params.id }}</p>
</template>
```

### 3. Update tsconfig.json

Remove the old client types reference. These were either added to an `env.d.ts`:

```diff
-/// <reference types="unplugin-vue-router/client" />
```

or to your `tsconfig.json`:

```json
// Before
{
  "include": ["./typed-router.d.ts", "unplugin-vue-router/client"]
}

// After
{
  "include": ["./typed-router.d.ts"]
}
```

It's also recommended to remove the `./typed-router.d.ts` from your `tsconfig.json` and place it inside `src/`, as it's automatically included by most setups:

```ts
// vite.config.ts
export default defineConfig({
  plugins: [
    VueRouter({
      dts: 'src/routes.d.ts',
    }),
    Vue(),
  ],
})
```

This will be the default in a future version.

## [4.6.4](https://github.com/vuejs/router/compare/v4.6.3...v4.6.4) (2025-12-11)

### Bug Fixes

- **experimental:** isActive with custom params ([edca66c](https://github.com/vuejs/router/commit/edca66c6da5650aaa98f47ff9f4c125bbb05bb7f))
- make the build output compatible with v4.5 ([#2591](https://github.com/vuejs/router/issues/2591)) ([42bc246](https://github.com/vuejs/router/commit/42bc246f74d2c0720ebe444d35fc4977b4c4fc6c))

### Features

- **experimental:** basic alias ([ded2d57](https://github.com/vuejs/router/commit/ded2d578954752e5d1fb3f0ed0fc028bb7bd0786))
- **experimental:** handle redirect types ([92efba7](https://github.com/vuejs/router/commit/92efba791e263e9bda23eb6f9e97c44b4e6ddb57))

## [4.6.3](https://github.com/vuejs/router/compare/v4.6.2...v4.6.3) (2025-10-16)

### Bug Fixes

- reinstate ESM browser builds ([#2572](https://github.com/vuejs/router/issues/2572)) ([09d63d3](https://github.com/vuejs/router/commit/09d63d3ff836a775231bf65ceaa11839bfed191f))

## [4.6.2](https://github.com/vuejs/router/compare/v4.6.1...v4.6.2) (2025-10-15)

### Bug Fixes

- avoid passing leading ? to parseQuery ([af822e4](https://github.com/vuejs/router/commit/af822e46ba67f45a8aa087bdf16cdaaa8a02c623)), closes [#2571](https://github.com/vuejs/router/issues/2571)

## [4.6.1](https://github.com/vuejs/router/compare/v4.6.0...v4.6.1) (2025-10-15)

Add back `dist/vue-router.esm-bundler.js` for better retro compatibility with existing wrappers. Note this will be removed in next major and a warning has been added. See #2569

## [4.6.0](https://github.com/vuejs/router/compare/v4.5.1...v4.6.0) (2025-10-14)

This release refactors the build to use `tsup`. Please report any issue you may find regarding to types or incorrectly unresolved exports

There is a new `vue-router/experimental` export which is used mainly by `unplugin-vue-router` with the new custom resolvers that bring a smaller router runtime, faster route matching, custom param types and matching on query parameters. There is still some work to do so the API is still experimental and may change in future releases. If you want to give it a try, check the [experimental playground in unplugin-vue-router](https://github.com/posva/unplugin-vue-router/tree/main/playground-experimental). If you use file based routing, this will be a transparent upgrade for you (in the future). Currently it still lacks a couple of features like `alias` and dynamic routing.

### Features

- A new experimental Custom resolvers features, meant to replace in the future the current implementation but partially introduced through `vue-router/experimental`. Meant to be used in combination with `unplugin-vue-router` for the moment. Still lacking documentation

### Bug Fixes

- **routerlink:** allow event handlers under strictTemplates (fix [#2484](https://github.com/vuejs/router/issues/2484)) ([#2548](https://github.com/vuejs/router/issues/2548)) ([8f35c6d](https://github.com/vuejs/router/commit/8f35c6db0b6bd49c6f947331d5d4c249febb483c))
- **router:** use pagehide for iOS navigation ([#2537](https://github.com/vuejs/router/issues/2537)) ([e0e38ab](https://github.com/vuejs/router/commit/e0e38abd0ba1cabdaaf4616b59296701fe4942a0))
- **types:** missing options in RouteLocationGeneric ([3be0abd](https://github.com/vuejs/router/commit/3be0abd56190b957806c97d5a1412948f230fc39))

### Performance Improvements

- parseURL minor improvements ([f89a842](https://github.com/vuejs/router/commit/f89a842f580a632bdb60a7ef84fd119f4bf3e199))

## [4.5.1](https://github.com/vuejs/router/compare/v4.5.0...v4.5.1) (2025-04-25)

### Features

- memory history stores state ([#2491](https://github.com/vuejs/router/issues/2491)) ([24ff936](https://github.com/vuejs/router/commit/24ff936bed41166a03f365ab1437960f6426bed1))
- **types:** add support for children routes as union ([#2475](https://github.com/vuejs/router/issues/2475)) ([0ce408d](https://github.com/vuejs/router/commit/0ce408dadbb45a4790e2ccee311a032cc7c6d957))

### Bug Fixes

- missing viewTransition prop on RouterLink ([#2465](https://github.com/vuejs/router/issues/2465)) ([2ddd19f](https://github.com/vuejs/router/commit/2ddd19fcfb9877b6952d55c75989fea6ba6a1367))

## [4.5.0](https://github.com/vuejs/router/compare/v4.4.5...v4.5.0) (2024-11-25)

### Features

- **link:** add view-transition prop ([#2356](https://github.com/vuejs/router/issues/2356)) ([e978eb8](https://github.com/vuejs/router/commit/e978eb8efeef193dfaf5f358a56109633d17fc56))
- throw if parent and child routes have the same name ([#2267](https://github.com/vuejs/router/issues/2267)) ([8c73877](https://github.com/vuejs/router/commit/8c73877dc159fb7d736f9d0a71ba22e8130012a3))

### Bug Fixes

- combining 'end' and 'strict' ([#2154](https://github.com/vuejs/router/issues/2154)) ([ab62098](https://github.com/vuejs/router/commit/ab62098b4f47b910ad89b8f08b882bf0d38c973f))
- custom directive doesn't work when custom=true ([#2377](https://github.com/vuejs/router/issues/2377)) ([0d8d997](https://github.com/vuejs/router/commit/0d8d9978cbf1cae77ee4d9ac6cec69cc341a8243))
- **router:** allow duplicated navigation on back + redirect ([#2133](https://github.com/vuejs/router/issues/2133)) ([d992bb2](https://github.com/vuejs/router/commit/d992bb2085cadf01b270e4f04b3d91c4fd5a70e3))

## [4.4.5](https://github.com/vuejs/router/compare/v4.4.4...v4.4.5) (2024-09-13)

### Bug Fixes

- fix mods in aliases ([5e20afb](https://github.com/vuejs/router/commit/5e20afb899503aa2101b3e67fd6341d26d2865cd))
- make internal property non enumerable ([a8df616](https://github.com/vuejs/router/commit/a8df616bfda2feb7aa6b738054a02e241d4f276b))
- mods must be added only wiht defineProperty ([c7dd2a1](https://github.com/vuejs/router/commit/c7dd2a1d686beecbc6883c3f9614c50aea30a5d2))

## [4.4.4](https://github.com/vuejs/router/compare/v4.4.3...v4.4.4) (2024-09-10)

### Features

- **loaders:** internal mods in route records ([5ff2cd0](https://github.com/vuejs/router/commit/5ff2cd09d656a6f5ff38517c87d48b89f41ff49b))

### Bug Fixes

- **ssr:** handle symboless Modules in dynamic imports ([#2355](https://github.com/vuejs/router/issues/2355)) ([4861467](https://github.com/vuejs/router/commit/4861467e60a9e20d00cb46e4b9bbce1a2e129e0e))

## [4.4.3](https://github.com/vuejs/router/compare/v4.4.2...v4.4.3) (2024-08-06)

### Bug Fixes

- reorder exports in `package.json` ([#2323](https://github.com/vuejs/router/issues/2323)) ([7422b15](https://github.com/vuejs/router/commit/7422b15e6fcf57819f82a1384c9a2a73e32e186f))

## [4.4.2](https://github.com/vuejs/router/compare/v4.4.1...v4.4.2) (2024-08-01)

### Bug Fixes

- **types:** revert stricter meta ([d4d0087](https://github.com/vuejs/router/commit/d4d0087eae5721f73bde445be33407875a92a1ca)), closes [#2319](https://github.com/vuejs/router/issues/2319)

## [4.4.1](https://github.com/vuejs/router/compare/v4.4.0...v4.4.1) (2024-07-31)

### Features

- **warn:** fix links to docs ([0cb5797](https://github.com/vuejs/router/commit/0cb57971efd767777011e872e9cc327e0a0da79f))

### Bug Fixes

- router typescript definations related to vue package ([#2295](https://github.com/vuejs/router/issues/2295)) ([a495ce0](https://github.com/vuejs/router/commit/a495ce0e1d545d521673d21af43e63a761b53e27))
- **types:** stricter meta with required fields ([423d9f7](https://github.com/vuejs/router/commit/423d9f763ed033dd6687ce7687c859c92554a60d))

## [4.4.0](https://github.com/vuejs/router/compare/v4.4.0-alpha.3...v4.4.0) (2024-06-21)

## [4.4.0-alpha.3](https://github.com/vuejs/router/compare/v4.4.0-alpha.2...v4.4.0-alpha.3) (2024-06-19)

### Features

- add a clearRoutes method ([abe223d](https://github.com/vuejs/router/commit/abe223dab44a092682eed5f77b0e231ff2392076))

## [4.4.0-alpha.2](https://github.com/vuejs/router/compare/v4.4.0-alpha.1...v4.4.0-alpha.2) (2024-06-12)

### Bug Fixes

- allow arbitrary strings in RouteLocationRaw ([a7a8452](https://github.com/vuejs/router/commit/a7a8452d137024d607d803a4009a5d55419259f2))

## [4.4.0-alpha.1](https://github.com/vuejs/router/compare/v4.4.0-alpha.0...v4.4.0-alpha.1) (2024-06-12)

### Features

- type useLink ([6a90774](https://github.com/vuejs/router/commit/6a907746db930161902d80e0d254c56e6a273482))

## [4.4.0-alpha.0](https://github.com/vuejs/router/compare/v4.3.3...v4.4.0-alpha.0) (2024-06-11)

### Features

- wip typed routes ([f92282b](https://github.com/vuejs/router/commit/f92282b896ccf92360d781832435e1ae86314e0e))

## [4.3.3](https://github.com/vuejs/router/compare/v4.3.2...v4.3.3) (2024-06-10)

### Performance Improvements

- use a binary search for insertMatcher ([#2137](https://github.com/vuejs/router/issues/2137)) ([e9f6ae3](https://github.com/vuejs/router/commit/e9f6ae3d61b91892f88fa26a6c224e0166b874ff))

## [4.3.2](https://github.com/vuejs/router/compare/v4.3.1...v4.3.2) (2024-04-18)

### Bug Fixes

- Revert "fix: avoid normalizing the fullPath ([#2189](https://github.com/vuejs/router/issues/2189))" ([b78aa98](https://github.com/vuejs/router/commit/b78aa98792e86e08b76eb879e496fe1c300c1e18)), closes [vuejs/router#2216](https://github.com/vuejs/router/issues/2216)

## [4.3.1](https://github.com/vuejs/router/compare/v4.3.0...v4.3.1) (2024-04-17)

### Features

- **dx:** warn when `addRoute` cannot find the parent ([#2157](https://github.com/vuejs/router/issues/2157)) ([6377083](https://github.com/vuejs/router/commit/63770832d01a86a7464fde744e94058aae07de2e))
- **dx:** warn when passing undefined/null locations ([#2158](https://github.com/vuejs/router/issues/2158)) ([089378b](https://github.com/vuejs/router/commit/089378bb973a6d91ddfe8eea76a670cd805fb5cf))

### Bug Fixes

- avoid normalizing the fullPath ([#2189](https://github.com/vuejs/router/issues/2189)) ([c54fc84](https://github.com/vuejs/router/commit/c54fc8407bd1944a3b724fbcc7f6fbac5ff45f0f)), closes [vuejs/router#2187](https://github.com/vuejs/router/issues/2187)

## [4.3.0](https://github.com/vuejs/router/compare/v4.2.5...v4.3.0) (2024-02-21)

### Features

- allow auto types ([2d1dd2a](https://github.com/vuejs/router/commit/2d1dd2ad721d7e62d801d6788ba056444aa09bad))

### Bug Fixes

- check document for browser instead of window ([#2042](https://github.com/vuejs/router/issues/2042)) ([5631732](https://github.com/vuejs/router/commit/5631732cbafd0c780db449fd820607a75b9b82aa))
- decode hash when parsing urls ([#2061](https://github.com/vuejs/router/issues/2061)) ([6f160b9](https://github.com/vuejs/router/commit/6f160b931e8647e15217a3ecf9efcc2152366fc6)), closes [#2060](https://github.com/vuejs/router/issues/2060)
- **guards:** run beforeRouteEnter with app context ([#2117](https://github.com/vuejs/router/issues/2117)) ([6a69696](https://github.com/vuejs/router/commit/6a696961a42d1d39640d36a1e65e5097b50030b8)), closes [vuejs/router#2051](https://github.com/vuejs/router/issues/2051)
- handle undefined path in router resolve ([0ec4862](https://github.com/vuejs/router/commit/0ec4862ff54207c1c207027ed240e24efcfeb6cf))
- keep optional params coming from a parent record ([#2031](https://github.com/vuejs/router/issues/2031)) ([04b50e5](https://github.com/vuejs/router/commit/04b50e5a2cf82f896f5200497386d8a2acdae738))

## [4.2.5](https://github.com/vuejs/router/compare/v4.2.4...v4.2.5) (2023-09-22)

### Bug Fixes

- **devtools:** display children with empty parent ([d7af338](https://github.com/vuejs/router/commit/d7af338d9e27e77ac109bf7495e057a2df9a8752)), closes [posva/unplugin-vue-router#235](https://github.com/posva/unplugin-vue-router/issues/235)

## [4.2.4](https://github.com/vuejs/router/compare/v4.2.3...v4.2.4) (2023-07-06)

### Bug Fixes

- allow removing guards within the guard ([d60d36c](https://github.com/vuejs/router/commit/d60d36c49bbbd308618926ff0131890bfed2cdff))

## [4.2.3](https://github.com/vuejs/router/compare/v4.2.2...v4.2.3) (2023-07-05)

### Performance Improvements

- use getter instead of `computed` for route location ([#1916](https://github.com/vuejs/router/issues/1916)) ([f1b839e](https://github.com/vuejs/router/commit/f1b839e7fc46d5b24dadb64cdc8e3cc95010ccfa))

## [4.2.2](https://github.com/vuejs/router/compare/v4.2.1...v4.2.2) (2023-05-29)

## [4.2.1](https://github.com/vuejs/router/compare/v4.2.0...v4.2.1) (2023-05-18)

### Bug Fixes

- **types:** revert declare module vue ([b8d417a](https://github.com/vuejs/router/commit/b8d417a5b81c94aa5eb252782b07cb2b471d3a4e))

## [4.2.0](https://github.com/vuejs/router/compare/v4.1.6...v4.2.0) (2023-05-11)

### Features

- allow inject within global navigation guards ([909c45b](https://github.com/vuejs/router/commit/909c45be199fbf48e55f3f7e681e93c259e82a14))
- **warn:** improve infinite redirect warning message ([2abecb7](https://github.com/vuejs/router/commit/2abecb71500e08f11e1686a57110afb71f625433))
- **warn:** infinite redirection up to 30 ([376edd3](https://github.com/vuejs/router/commit/376edd32c39af004ee3689f569f0da65418c9577)), closes [#1643](https://github.com/vuejs/router/issues/1643)

### Bug Fixes

- **location:** correctly parse url ending with . ([cc6e255](https://github.com/vuejs/router/commit/cc6e255b9c579ad975fbc9bd309e7b2f1f80bf82)), closes [#1620](https://github.com/vuejs/router/issues/1620)
- remove nullish params when resolving ([#1814](https://github.com/vuejs/router/issues/1814)) ([15e20cb](https://github.com/vuejs/router/commit/15e20cbb7baedb42e44e10d5d69ffb2a3124360f))
- **warn:** avoid redundant usage warn ([#1797](https://github.com/vuejs/router/issues/1797)) ([bbd80ad](https://github.com/vuejs/router/commit/bbd80adb627d4ee3f3e0ef7f7a1f99a2c5e0edf6))

## [4.1.6](https://github.com/vuejs/router/compare/v4.1.5...v4.1.6) (2022-10-24)

### Features

- **matcher:** avoid empty records to be reached ([756f755](https://github.com/vuejs/router/commit/756f755731284f0f1899a2f8b62cb074b6f0f842))
- **types:** improve link and view slots ([#1544](https://github.com/vuejs/router/issues/1544)) ([4a0cc8b](https://github.com/vuejs/router/commit/4a0cc8b9c1e642cdf47cc007fa5bbebde70afc66))

## [4.1.5](https://github.com/vuejs/router/compare/v4.1.4...v4.1.5) (2022-08-26)

### Features

- **warn:** better wording ([4cc3093](https://github.com/vuejs/router/commit/4cc3093d0485cbd968ff096d1878bee40b7e47a9)), closes [#1530](https://github.com/vuejs/router/issues/1530)
- **warn:** warn against removed params ([fdbaf83](https://github.com/vuejs/router/commit/fdbaf83a5fa359343697ec26f4f4a54aac73b241)), closes [#1527](https://github.com/vuejs/router/issues/1527)

## [4.1.4](https://github.com/vuejs/router/compare/v4.1.3...v4.1.4) (2022-08-22)

### Features

- pass state in guards and redirect ([add447b](https://github.com/vuejs/router/commit/add447b4595330750b05e9c1dda07cd5b2e6d41f)), closes [#1472](https://github.com/vuejs/router/issues/1472)

### Bug Fixes

- **build:** production mjs import ([53f7206](https://github.com/vuejs/router/commit/53f720622aa273e33c05517fa917cdcfbfba52bc)), closes [#1516](https://github.com/vuejs/router/issues/1516)
- **build:** remove devtools in cjs production ([5b8983d](https://github.com/vuejs/router/commit/5b8983d04592c1420837c4533ee3b6cf6a07a314)), closes [#1524](https://github.com/vuejs/router/issues/1524)
- **matcher:** remove unused params ([e887570](https://github.com/vuejs/router/commit/e8875705eb8b8a0756544174b85a1a3c2de55ff6)), closes [#1497](https://github.com/vuejs/router/issues/1497)

## [4.1.3](https://github.com/vuejs/router/compare/v4.1.2...v4.1.3) (2022-07-27)

### Bug Fixes

- allow overriding replace in guards ([f0f448a](https://github.com/vuejs/router/commit/f0f448abe0d9c64e35aec8c1906ef4bf7059577f)), closes [#1471](https://github.com/vuejs/router/issues/1471)
- avoid restore on cancelled pop navigations ([66491c1](https://github.com/vuejs/router/commit/66491c1fb56de924337ac35a0d235e662d138480))
- **matcher:** correctly resolve empty paths with optional params ([4d5182a](https://github.com/vuejs/router/commit/4d5182a3e8e74e1bb66b641c39391349be6d963b)), closes [#1475](https://github.com/vuejs/router/issues/1475)
- **types:** allow redirect with children ([9f0d999](https://github.com/vuejs/router/commit/9f0d9997b681b33b5ad2180399612fba14898372)), closes [#1476](https://github.com/vuejs/router/issues/1476)

## [4.1.2](https://github.com/vuejs/router/compare/v4.1.1...v4.1.2) (2022-07-11)

### Features

- **types:** simplify props types ([2df87ef](https://github.com/vuejs/router/commit/2df87efda150027b5e455958f284db8f755caa1a))

### Bug Fixes

- allow requiring in cjs context ([#1465](https://github.com/vuejs/router/issues/1465)) ([5f3febe](https://github.com/vuejs/router/commit/5f3febe86bf2ee656e64c430f102c19ec081abc7))
- force relativse link in types exportcs ([8082035](https://github.com/vuejs/router/commit/8082035b097bcb1e50c659a802b127d26c56afa5))
- **types:** adds ESM export of types ([#1457](https://github.com/vuejs/router/issues/1457)) ([e82a89c](https://github.com/vuejs/router/commit/e82a89c19a367fd91348c0e0f2bbbdacb646d2aa))
- **types:** allow `symbol` type ([#1460](https://github.com/vuejs/router/issues/1460)) ([0f053db](https://github.com/vuejs/router/commit/0f053db4cbafdac8d5174e9ae841969274f916f1))

## [4.1.1](https://github.com/vuejs/router/compare/v4.1.0...v4.1.1) (2022-07-05)

### Bug Fixes

- remove browser export ([64b1ccf](https://github.com/vuejs/router/commit/64b1ccf25166882af4dffc194bc5b796c472096a))
- **types:** allow simpler type check of route records ([#1453](https://github.com/vuejs/router/issues/1453)) ([e3078a4](https://github.com/vuejs/router/commit/e3078a4190c799ec4f01fa5c46d64c54c0e95034)), closes [#1452](https://github.com/vuejs/router/issues/1452)
- **types:** remove unnecessary readonly ([4bb989d](https://github.com/vuejs/router/commit/4bb989d36798243df1eb186c4ec01d9fd97d1f26))

## [4.1.0](https://github.com/vuejs/router/compare/v4.0.16...v4.1.0) (2022-07-04)

### Features

- add typed router link ([d02d19f](https://github.com/vuejs/router/commit/d02d19f07985c7d6edf167eb59c3f18273b91ec0))
- **devtools:** warn against old devtools version ([8462551](https://github.com/vuejs/router/commit/8462551c6b9354772689e56d3718375f3211b0eb)), closes [#1338](https://github.com/vuejs/router/issues/1338)
- **types:** allow extending global types ([31aaf3b](https://github.com/vuejs/router/commit/31aaf3b82aae5c553a0bacd52d0be1c602e0ab30))
- **types:** typed string routes ([fdcb946](https://github.com/vuejs/router/commit/fdcb94651cb44d4149782403978b37dc4b3312e7))

### Performance Improvements

- **types:** reduce tuple amount for string paths ([be942c8](https://github.com/vuejs/router/commit/be942c838684613393c726b7eccfa115617c7fad))

## [4.0.16](https://github.com/vuejs/router/compare/v4.0.15...v4.0.16) (2022-06-09)

### Bug Fixes

- **compat:** force router-link mode to Vue 3 ([#1426](https://github.com/vuejs/router/issues/1426)) ([0478512](https://github.com/vuejs/router/commit/047851299c4c438cc977f6d5d7da455eb69195db))
- **matcher:** leave catchall routes at the end ([77f0998](https://github.com/vuejs/router/commit/77f099835a237e5b996ff4af19d1488b49990c38)), closes [#1435](https://github.com/vuejs/router/issues/1435)

## [4.0.15](https://github.com/vuejs/router/compare/v4.0.14...v4.0.15) (2022-05-04)

### Bug Fixes

- **matcher:** keep trailing slash on empty optional params ([2f1e9b9](https://github.com/vuejs/router/commit/2f1e9b976d7c5c1ada38c57f276304688d31b7e4)), closes [#1357](https://github.com/vuejs/router/issues/1357)
- setup history listeners once ([faa8562](https://github.com/vuejs/router/commit/faa85624d37367c638fb9272a4130d8524143120)), closes [#1344](https://github.com/vuejs/router/issues/1344)
- **view:** handle @vue/compat automatically ([92becf6](https://github.com/vuejs/router/commit/92becf6dc6c4ef21985abb52887b4cec626f5c82)), closes [#1315](https://github.com/vuejs/router/issues/1315)

## [4.0.14](https://github.com/vuejs/router/compare/v4.0.13...v4.0.14) (2022-03-10)

### Features

- **devtools:** use api.now() ([06ac7bb](https://github.com/vuejs/router/commit/06ac7bbc4caaacaf8f054aa2ee164517b99b18ba))

## [4.0.13](https://github.com/vuejs/router/compare/v4.0.12...v4.0.13) (2022-02-28)

### Bug Fixes

- **matcher:** add child before parent when using `addRoute` ([8744bba](https://github.com/vuejs/router/commit/8744bbae7789e236e5308f939fb4b2d946a8ca6d))
- **ssr:** reject unfinished initial navigation ([509fc0d](https://github.com/vuejs/router/commit/509fc0d5c78b32cbd5ce0c86f716774ad6163cad)), closes [#1305](https://github.com/vuejs/router/issues/1305)

## [4.0.12](https://github.com/vuejs/router/compare/v4.0.11...v4.0.12) (2021-10-14)

### Bug Fixes

- **history:** ensure base is normalized in memory history ([#1112](https://github.com/vuejs/router/issues/1112)) ([198a5bd](https://github.com/vuejs/router/commit/198a5bda8354ea6c3121f5fbf92ed93390e70cfb))

### Features

- **devtools:** display router view path ([3ce3834](https://github.com/vuejs/router/commit/3ce383402fbaa1539cdfe32cbdd48dfda5fbfa7b)), closes [#1119](https://github.com/vuejs/router/issues/1119)
- **warn:** improve message for onBeforeRoute\*() ([7d5230e](https://github.com/vuejs/router/commit/7d5230e556002b6ddd17c857ad43608590e9a7bd))

## [4.0.11](https://github.com/vuejs/router/compare/v4.0.10...v4.0.11) (2021-08-09)

### Bug Fixes

- **query:** empty object with custom stringify ([4dd2fbf](https://github.com/vuejs/router/commit/4dd2fbfeb486800a7d5fbc384eb567c3c6532f41))
- **router:** allow null | undefined for params ([ebca15a](https://github.com/vuejs/router/commit/ebca15a0140453c6671fdae7a9864badc650531e))
- **router:** invalidate ongoing navigation when unmounting ([d8fb7d0](https://github.com/vuejs/router/commit/d8fb7d0ab1694fe86edbd52668f84fb9bb9f4dcf))
- **types:** Support `undefined` in NavigationGuardNext ([#1059](https://github.com/vuejs/router/issues/1059)) ([6cce232](https://github.com/vuejs/router/commit/6cce232ba0dc5d89f6a53c1af674a8e0c6eb8790))

## [4.0.10](https://github.com/vuejs/router/compare/v4.0.9...v4.0.10) (2021-06-21)

### Features

- **devtools:** display components using `useLink()` ([aab8c04](https://github.com/vuejs/router/commit/aab8c0414af6784fc0250fb4b81be4186ff4cfec)), closes [#1003](https://github.com/vuejs/router/issues/1003)
- **link:** expose useLink on RouterLink as internal ([#1002](https://github.com/vuejs/router/issues/1002)) ([57b1468](https://github.com/vuejs/router/commit/57b1468645248068c76b809efd10f3f42762d52b))

## [4.0.9](https://github.com/vuejs/router/compare/v4.0.8...v4.0.9) (2021-06-16)

### Bug Fixes

- **guards:** propagate lazy loading rejections ([3d465cc](https://github.com/vuejs/router/commit/3d465cc128b2f5c109e71386760c7b99e3d71bce))
- **hash:** force navigation restore on manual navigation ([#921](https://github.com/vuejs/router/issues/921)) ([e08a0d0](https://github.com/vuejs/router/commit/e08a0d0b64d2798164895da430de7edbb66d7ead)), closes [#916](https://github.com/vuejs/router/issues/916)
- **link:** catch errors ([e7b2156](https://github.com/vuejs/router/commit/e7b2156c7436f18d1a08694f502eb00b10029f1c))
- **query:** allow arbitrary keys in queries ([a57b5f1](https://github.com/vuejs/router/commit/a57b5f179b8859776550f3b754f972fad8955566)), closes [#880](https://github.com/vuejs/router/issues/880)
- **warn:** drop unused params on string redirect ([bed24df](https://github.com/vuejs/router/commit/bed24dff90c19a0ee3e335dbe43ed9ddbfc74542)), closes [#951](https://github.com/vuejs/router/issues/951)

### Features

- **devtools:** group navigation errors ([a776a84](https://github.com/vuejs/router/commit/a776a8402b7ae5bdc017409f26d4574bcee4858b))
- **errors:** add to and from to router.onError()` ([c76feab](https://github.com/vuejs/router/commit/c76feabf3703f06bff400d7aa84edede48329b82))
- **errors:** log errors when no error handlers ([46a354e](https://github.com/vuejs/router/commit/46a354ec5b9359bb1dcd3ac82716e898b3843ae4))

## [4.0.8](https://github.com/vuejs/router/compare/v4.0.6...v4.0.8) (2021-05-13)

This release is a correct tag and doesn't contain any extra changes.

## [4.0.7](https://github.com/vuejs/router/compare/v4.0.6...v4.0.7) (2021-05-13)

### Bug Fixes

- **$route:** Make $route have an enumerable type ([#912](https://github.com/vuejs/router/issues/912)) ([d90520e](https://github.com/vuejs/router/commit/d90520eb36ca310f52b22caeb88fd8cb06dca04a))
- **devtools:** stabilize record id ([#897](https://github.com/vuejs/router/issues/897)) ([c6460f0](https://github.com/vuejs/router/commit/c6460f09aab3a834121dc58fc5880c81a65147ef))
- **history:** make properties enumerable ([8e6ebdf](https://github.com/vuejs/router/commit/8e6ebdf75adc1ab662e46835c5b7f078bc68a93b))
- **history:** proper destroy in memory history ([9d188aa](https://github.com/vuejs/router/commit/9d188aa165aeb12aa3771aaa56a269f5dad3ccf6))
- **query:** filter undefined values in arrays ([df25fb5](https://github.com/vuejs/router/commit/df25fb5c34ae4a1540d375ad078705719b56332b))
- **query:** prevent trailing & in query ([#935](https://github.com/vuejs/router/issues/935)) ([885bb06](https://github.com/vuejs/router/commit/885bb06bb590944f2e58176151f7b7a6acbc1b4e))
- do not allow invalid hazardous keys in query ([#880](https://github.com/vuejs/router/issues/880)) ([ecd52e0](https://github.com/vuejs/router/commit/ecd52e017ac30fa996d4796974371374f65640d1))

## [4.0.6](https://github.com/vuejs/router/compare/v4.0.5...v4.0.6) (2021-04-06)

### Bug Fixes

- **link:** let vue merge attrs ([4142871](https://github.com/vuejs/router/commit/4142871189dbb13e1ce2d6be8d82bd5aa27526a3)), closes [#846](https://github.com/vuejs/router/issues/846)
- **link:** use flush post in devtools watcher ([4108814](https://github.com/vuejs/router/commit/41088143c62244fe7b198e0907f4f6f98852df62)), closes [#845](https://github.com/vuejs/router/issues/845)

### Features

- **types:** allow currentLocation param in resolve ([add6ce9](https://github.com/vuejs/router/commit/add6ce9677ffd2c636e215ffab5ddbdef22b0158))
- **warn:** throws if history is missing ([#844](https://github.com/vuejs/router/issues/844)) ([dd8bf6c](https://github.com/vuejs/router/commit/dd8bf6cf48db352cef72f419a14d1540818eb6ff))

## [4.0.5](https://github.com/vuejs/router/compare/v4.0.4...v4.0.5) (2021-03-11)

### Bug Fixes

- **guards:** avoid enter guards between aliases ([0048b9b](https://github.com/vuejs/router/commit/0048b9b1b0fd0a0652fdabb683309fc5c0d5dbe4))
- **guards:** ensure beforeRouteUpdate works with aliases ([#819](https://github.com/vuejs/router/issues/819)) ([45ecb20](https://github.com/vuejs/router/commit/45ecb205920be60c9b454dbb55cf4fe213bbc697)), closes [#805](https://github.com/vuejs/router/issues/805)
- **view:** correctly reuse instance guards ([#795](https://github.com/vuejs/router/issues/795)) ([d4fde59](https://github.com/vuejs/router/commit/d4fde599803a1be9d4823de0e406c9ce66143e2c))

### Features

- **devtools:** group navigations ([d3b5dfb](https://github.com/vuejs/router/commit/d3b5dfb6d8a3da96ee93426dc4b5429581e8a739))

## [4.0.4](https://github.com/vuejs/router/compare/v4.0.3...v4.0.4) (2021-02-19)

### Bug Fixes

- **devtools:** id and label ([#742](https://github.com/vuejs/router/issues/742)) ([d034307](https://github.com/vuejs/router/commit/d034307444860fb834b0f5b5a1ddd0cce9d6d842))
- **guards:** vue-class-component call guards on first... ([#755](https://github.com/vuejs/router/issues/755)) ([06f942d](https://github.com/vuejs/router/commit/06f942d0fbe1c5c86dc7e17d38c00d595854bd4f))
- **matcher:** force leading slash with optional param in multi segments ([11c882f](https://github.com/vuejs/router/commit/11c882f8f3b56d2c87fc095c46eb8050fbbf61df))
- **warn:** should not warn missing optional params in aliases ([92f8901](https://github.com/vuejs/router/commit/92f8901f54775cb4b3d1f2415b6a2b3ff77eb440))

### Features

- **types:** make meta type safe with unknown ([eef0472](https://github.com/vuejs/router/commit/eef0472e3589ed0a6df0528a7b96f1d7bf316843))

## [4.0.3](https://github.com/vuejs/router/compare/v4.0.2...v4.0.3) (2021-01-11)

### Bug Fixes

- **hash:** allow base tag different from base parameter ([85b1bff](https://github.com/vuejs/router/commit/85b1bff96fbb6e21cd556b688f6085b6fbfe993f)), closes [#685](https://github.com/vuejs/router/issues/685)
- **link:** use replace prop ([6edba5c](https://github.com/vuejs/router/commit/6edba5cf676bde94e5ebdb370a4146dc8f6b058e)), closes [#702](https://github.com/vuejs/router/issues/702)

### Features

- **types:** expose RouteParamsRaw ([09bbc89](https://github.com/vuejs/router/commit/09bbc895cd422af8354664062b29131ae32472d7))
- **warn:** more specific warnings ([2cd8d86](https://github.com/vuejs/router/commit/2cd8d867beda6f7c54578d40934774547866e069))
- **warn:** warn defineAsyncComponent usage in routes ([#682](https://github.com/vuejs/router/issues/682)) ([9520d66](https://github.com/vuejs/router/commit/9520d66112c0f2922f4284cda1e75b316ddf3488))

## [4.0.2](https://github.com/vuejs/router/compare/v4.0.1...v4.0.2) (2020-12-27)

### Bug Fixes

- **matcher:** clear customRe after consuming buffer ([#680](https://github.com/vuejs/router/issues/680)) ([4c0b825](https://github.com/vuejs/router/commit/4c0b82507e1f949d55daffd06756615cd704e090)), closes [#679](https://github.com/vuejs/router/issues/679)
- **router:** allow replace to have query and hash ([6a8ccb6](https://github.com/vuejs/router/commit/6a8ccb6e3b80aef00dda7e73be2afb433d871a32)), closes [#668](https://github.com/vuejs/router/issues/668)
- **router:** do not restore history when ... ([db267be](https://github.com/vuejs/router/commit/db267be72bace7c99a0c65669ab04ce770e1532c)), closes [#662](https://github.com/vuejs/router/issues/662)
- **router-view:** disable inheritAttrs ([1e58574](https://github.com/vuejs/router/commit/1e58574e6175f591f7fb24bcfc6e11045e7b0148)), closes [#674](https://github.com/vuejs/router/issues/674)
- **types:** add missing exported types ([034c71c](https://github.com/vuejs/router/commit/034c71c72ca46d242daf53ae54ab67e6f7800f91))
- spread operator compatible ([a2f3e91](https://github.com/vuejs/router/commit/a2f3e91cb3e3ae61118d803ce938d6f4eea76116))

## [4.0.1](https://github.com/vuejs/router/compare/v4.0.0...v4.0.1) (2020-12-07)

### Bug Fixes

- **build:** rollback rollup plugin commonjs ([9486950](https://github.com/vuejs/router/commit/9486950f3399bda34ab2840b83fd123ac5ce7ce9))

# [4.0.0](https://github.com/vuejs/router/compare/v4.0.0-rc.6...v4.0.0) (2020-12-07)

### Bug Fixes

- **router-view:** properly use route prop when nested ([b74051a](https://github.com/vuejs/router/commit/b74051a6bde7524d1a7cc6cc1daacb213987faa0))
- **router-view:** return one node when possible ([d18e500](https://github.com/vuejs/router/commit/d18e500da2ed017be30871628a5cc59324bec15c)), closes [#537](https://github.com/vuejs/router/issues/537)

### Features

- expose routerViewLocationKey as internal ([f498646](https://github.com/vuejs/router/commit/f498646c3bc2ad480be7a3d0f11aa11710729911))

# [4.0.0-rc.6](https://github.com/vuejs/router/compare/v4.0.0-rc.5...v4.0.0-rc.6) (2020-11-30)

### Bug Fixes

- **guards:** correctly reuse guards ([#616](https://github.com/vuejs/router/issues/616)) ([95d44c8](https://github.com/vuejs/router/commit/95d44c8ff2a961e052fd67b2160b87fb32d0ffb4)), closes [#614](https://github.com/vuejs/router/issues/614)

### Features

- **devtools:** improve active + match in routes inspector ([9f59489](https://github.com/vuejs/router/commit/9f59489f04cedfca5ba55da019b2dc790e926fd7))
- **types:** expose `LocationQueryValueRaw` as internal ([dc02850](https://github.com/vuejs/router/commit/dc028500c3e931ed5fd6beedf58b5425f5115b52))

# [4.0.0-rc.5](https://github.com/vuejs/router/compare/v4.0.0-rc.4...v4.0.0-rc.5) (2020-11-21)

### Features

- **scroll:** allow modifying scrollBehavior in options ([#602](https://github.com/vuejs/router/issues/602)) ([d6651f5](https://github.com/vuejs/router/commit/d6651f5f954c8ecaf1a77ec209d5aba06343e867))

# [4.0.0-rc.4](https://github.com/vuejs/router/compare/v4.0.0-rc.3...v4.0.0-rc.4) (2020-11-20)

### Features

- expose symbols as internals ([ef62d96](https://github.com/vuejs/router/commit/ef62d9645c456f069699480ae3f2c3dd97b9d30d))

# [4.0.0-rc.3](https://github.com/vuejs/router/compare/v4.0.0-rc.2...v4.0.0-rc.3) (2020-11-14)

### Bug Fixes

- trigger redirect on popstate ([#592](https://github.com/vuejs/router/issues/592)) ([18dbdc2](https://github.com/vuejs/router/commit/18dbdc2745cf7bd2516d4576a8d6a21de78516ec))
- **query:** encode space as + ([4d3dd5f](https://github.com/vuejs/router/commit/4d3dd5fd523cefc675aa7e61ed9b06b66e42b80c)), closes [#561](https://github.com/vuejs/router/issues/561)

# [4.0.0-rc.2](https://github.com/vuejs/router/compare/v4.0.0-rc.1...v4.0.0-rc.2) (2020-11-05)

### Features

- expose injection symbols as internals ([0056aca](https://github.com/vuejs/router/commit/0056aca5b251df2a18bab79e18874a18e0204b4d))
- **devtools:** add devtools plugin ([894d50d](https://github.com/vuejs/router/commit/894d50d351a40df95a3227840f5485f7e8b90432))
- **devtools:** add more ([ee07302](https://github.com/vuejs/router/commit/ee0730254522d6162114968e4d62b93e8b6f7f93))
- **devtools:** better search ([5d68a29](https://github.com/vuejs/router/commit/5d68a29386f34363b38c4138fbeae01ec538285e))
- **devtools:** support multiple router instances ([2e5d0d4](https://github.com/vuejs/router/commit/2e5d0d4d726ee6329745f34ca463a74820c5aa29))

# [4.0.0-rc.1](https://github.com/vuejs/router/compare/v4.0.0-beta.13...v4.0.0-rc.1) (2020-10-23)

### Features

- **warn:** improve warning for invalid components ([5985b65](https://github.com/vuejs/router/commit/5985b6560d40412d67311df10343ee6a119a0535)), closes [#517](https://github.com/vuejs/router/issues/517)

# [4.0.0-beta.13](https://github.com/vuejs/router/compare/v4.0.0-beta.12...v4.0.0-beta.13) (2020-10-02)

### Bug Fixes

- **encoding:** decode hash in string location ([11acb3d](https://github.com/vuejs/router/commit/11acb3dea072592f00a23b912d39c3fcf72dc6c3))
- **encoding:** differentiate keys and values in query ([a967e42](https://github.com/vuejs/router/commit/a967e427ab3bc5c1e6236b01f484a87b74a92be1))
- **encoding:** keep decoded hash when resolving ([1a8ffc1](https://github.com/vuejs/router/commit/1a8ffc19b0d2bfc17daec4cb04b96d174c73dd9d))
- **hash:** only pushState the hash part ([2a14c19](https://github.com/vuejs/router/commit/2a14c19e4f0313996fd075a6821f85d30c5cad66)), closes [#495](https://github.com/vuejs/router/issues/495)

### Features

- **warn:** help migrating catch all routes ([14e1eb9](https://github.com/vuejs/router/commit/14e1eb96485f74669f582a87f522d3b13b567c9c))
- print errors from lazy loading ([f6db91a](https://github.com/vuejs/router/commit/f6db91aaf496b85c80e74727575cc1c2b1d06282)), closes [#497](https://github.com/vuejs/router/issues/497)

# [4.0.0-beta.12](https://github.com/vuejs/router/compare/v4.0.0-beta.11...v4.0.0-beta.12) (2020-09-25)

### Bug Fixes

- **types:** extend @vue/runtime-core module ([#473](https://github.com/vuejs/router/issues/473)) ([556cd4b](https://github.com/vuejs/router/commit/556cd4b4af3d7ac1aa1c66848f5ab1bc33d13153))

# [4.0.0-beta.11](https://github.com/vuejs/router/compare/v4.0.0-beta.10...v4.0.0-beta.11) (2020-09-20)

### Bug Fixes

- use post flush in modal example ([2024281](https://github.com/vuejs/router/commit/2024281902d62454d9159c87d4288d691cd0bce8))
- **guards:** use post watcher for instances ([3234c59](https://github.com/vuejs/router/commit/3234c5924f39fd9497866bfd160407256dc91bfe))

# [4.0.0-beta.10](https://github.com/vuejs/router/compare/v4.0.0-beta.9...v4.0.0-beta.10) (2020-09-18)

### Bug Fixes

- **history:** gracefully handle empty state ([cbcf2a9](https://github.com/vuejs/router/commit/cbcf2a95a2af001c8aea96f3c76c4c4ef139219f)), closes [#366](https://github.com/vuejs/router/issues/366)
- **types:** better type for navigate ([0384cb0](https://github.com/vuejs/router/commit/0384cb062d50f6be37512410b4c2d170896dc9cb))
- **types:** explicit types on navigate ([36d218c](https://github.com/vuejs/router/commit/36d218c15268d0d3d15d4ed3adc75c8cb09ed68b))
- **types:** fix types for redirect records ([a77f148](https://github.com/vuejs/router/commit/a77f1485323ef3b654077ecb227fd5a0373d3a2f))
- **warn:** correctly warn against unused next ([47cd7b9](https://github.com/vuejs/router/commit/47cd7b97bb7a3999178a26a4ca1af955178ea5d6))

### Code Refactoring

- **types:** Rename ScrollBehavior to RouterScrollBehavior ([9fc0996](https://github.com/vuejs/router/commit/9fc09969db854bc0201454fbecd546637b76213a))

### Features

- **router:** remove partial Promise from router.go ([6ed6eee](https://github.com/vuejs/router/commit/6ed6eee38b59eb0b6dec0bcb7d73e24203e20ba4))
- **types:** allow extending meta fields ([#407](https://github.com/vuejs/router/issues/407)) ([706e84f](https://github.com/vuejs/router/commit/706e84f0099a2a04485dfa98449fdc875442bb49))
- **warn:** point to scrollBehavior in message ([70ce7fe](https://github.com/vuejs/router/commit/70ce7feefac3fddd2a9641fcc2ccc66b4b108775))

### BREAKING CHANGES

- **router:** The `router.go()` methods doesn't return anything
  (like in Vue Router 3) anymore. The existing implementation was wrong as it
  would resolve the promise for the following navigation if `router.go()`
  was called with something that wasn't possible e.g. `router.go(-20)`
  right after entering the application would not do anything. Even worse,
  the promise returned by that call would resolve **after the next
  navigation**. There is no proper native API to implement this
  promise-based api properly, but one can write a version that should work
  in most scenarios by setting up multiple hooks right before calling
  `router.go()`:

```js
export function go(delta) {
  return new Promise((resolve, reject) => {
    function popStateListener() {
      clearTimeout(timeout)
    }
    window.addEventListener('popstate', popStateListener)

    function clearHooks() {
      removeAfterEach()
      removeOnError()
      window.removeEventListener('popstate', popStateListener)
    }

    // if the popstate event is not called, consider this a failure
    const timeout = setTimeout(() => {
      clearHooks()
      reject(new Error('Failed to use router.go()'))
      // It's unclear of what value would always work here
    }, 10)

    setImmediate

    const removeAfterEach = router.afterEach((_to, _from, failure) => {
      clearHooks()
      resolve(failure)
    })
    const removeOnError = router.onError(err => {
      clearHooks()
      reject(err)
    })

    router.go(delta)
  })
}
```

- **types:** there is already an existing type named `ScrollBehavior`,
  so we are renaming our type to avoid any confusions and allow the user
  to use both types at the same type (which given what the existing
  `ScrollBehavior` type is designed for, will likely happen).

# [4.0.0-beta.9](https://github.com/vuejs/router/compare/v4.0.0-beta.8...v4.0.0-beta.9) (2020-09-01)

Build related fixes

# [4.0.0-beta.8](https://github.com/vuejs/router/compare/v4.0.0-beta.7...v4.0.0-beta.8) (2020-09-01)

### Bug Fixes

- **router-view:** reuse saved instances in different records ([#446](https://github.com/vuejs/router/issues/446)) ([6554171](https://github.com/vuejs/router/commit/65541718b0d5af665fd87dc0e48770cba832a2bb))
- **types:** add HTML attributes for JSX ([06f3f8f](https://github.com/vuejs/router/commit/06f3f8fd7c3a32da331802fe5d3d19ced17200a3)), closes [#435](https://github.com/vuejs/router/issues/435)
- **types:** allow components defined via defineComponent ([#421](https://github.com/vuejs/router/issues/421)) ([e47c84c](https://github.com/vuejs/router/commit/e47c84c74a97ae7bb9095ea75f98a6fa8a216532))

### BREAKING CHANGES

- **router-view:** `onBeforeRouteLeave` and `onBeforeRouteUpdate` used to
  have access to the component instance through `instance.proxy` but given
  that:
  1. It has been marked as `internal` (<https://github.com/vuejs/vue-next/pull/1849>)
  2. When using `setup`, all variables are accessible on the scope (and
     should be accessed that way because the code minimizes better)
     It has been removed to prevent wrong usage and lighten Vue Router

# [4.0.0-beta.7](https://github.com/vuejs/router/compare/v4.0.0-beta.6...v4.0.0-beta.7) (2020-08-19)

### Bug Fixes

- **encoding:** encode partial params ([eb04117](https://github.com/vuejs/router/commit/eb041175c02ab0dac093823574a85bbbbf2056eb))
- **matcher:** avoid trailing slash with optional params ([faf0aab](https://github.com/vuejs/router/commit/faf0aab6451848e5b4330e1d01033137a0c42a5a))
- **types:** append declare module ([50ad404](https://github.com/vuejs/router/commit/50ad404ae45086f051b01ac552e4a3ab98535633)), closes [#419](https://github.com/vuejs/router/issues/419)
- **vetur:** update tags/attributes definition ([#408](https://github.com/vuejs/router/issues/408)) ([df8b2b1](https://github.com/vuejs/router/commit/df8b2b140155d1e4ad5d00cd17d57ab2046a75e2))

### Features

- **warn:** warn against infinite redirections ([e3dcc8d](https://github.com/vuejs/router/commit/e3dcc8d9477e17f9b92e22787b750edc4658b77a))

# [4.0.0-beta.6](https://github.com/vuejs/router/compare/v4.0.0-beta.5...v4.0.0-beta.6) (2020-08-05)

### Bug Fixes

- **router:** stack overflow with redirect ([3594011](https://github.com/vuejs/router/commit/359401107078348f0410abbd36cffb3b8d4d8f85)), closes [#404](https://github.com/vuejs/router/issues/404)

### Features

- **router-link:** add ariaCurrentValue prop ([23e6e9c](https://github.com/vuejs/router/commit/23e6e9c10b4f9cb9f074ebb4f56d2d99acac9097))
- add Vetur support ([1f1189f](https://github.com/vuejs/router/commit/1f1189fd23dc6ec318edd5d7e8f225b467d4d386)), closes [#381](https://github.com/vuejs/router/issues/381)

# [4.0.0-beta.5](https://github.com/vuejs/router/compare/v4.0.0-beta.4...v4.0.0-beta.5) (2020-08-03)

### Features

- resolve simple relative links ([af1deaa](https://github.com/vuejs/router/commit/af1deaab5e0fd1597a7cf7ee9a6d01cac507970d))
- **url:** simple resolve relative location ([69c44db](https://github.com/vuejs/router/commit/69c44db3fd5363a833675b4b0ef14f97ac691af6))
- **warn:** warn if guard returns without calling next ([6e16bdd](https://github.com/vuejs/router/commit/6e16bdd6338ea3b7da1f8a0b3000ec880be840d6))

# [4.0.0-beta.4](https://github.com/vuejs/router/compare/v4.0.0-beta.3...v4.0.0-beta.4) (2020-07-25)

### Bug Fixes

- **router-view:** render the slot when there is no match ([bae42d4](https://github.com/vuejs/router/commit/bae42d41c2240947e5b649e568cad274214c6346)), closes [#385](https://github.com/vuejs/router/issues/385)
- work on Edge by adding an argument to catch ([#383](https://github.com/vuejs/router/issues/383)) ([9580bea](https://github.com/vuejs/router/commit/9580bead1f03f1be95473e965daa1f1ee78921f3))

# [4.0.0-beta.3](https://github.com/vuejs/router/compare/v4.0.0-beta.2...v4.0.0-beta.3) (2020-07-21)

### Bug Fixes

- **guards:** call beforeRouteEnter once per named view ([f2846ff](https://github.com/vuejs/router/commit/f2846ff2a0796e58a9b04593909f7a30b7b68bb1))
- **guards:** remove registered update guards after leaving ([41bffda](https://github.com/vuejs/router/commit/41bffda49c24d560cfe555aa88bcebbbd1d03d68))
- **guards:** skip update and leave guards of unmounted views ([f22e70a](https://github.com/vuejs/router/commit/f22e70a6d15ce9834c9eb841d9fe9547c5d21e24))
- **hash:** allow url to contain search params before hash ([ae8b289](https://github.com/vuejs/router/commit/ae8b28934b1c9a092174ebd6fb5aa10aefe1de44)), closes [#378](https://github.com/vuejs/router/issues/378)

### Features

- **errors:** export isNavigationFailure ([28a9b25](https://github.com/vuejs/router/commit/28a9b25d976c325d3193cada8034a6e42297e665))
- **guards:** allow guards to return a value instead of calling next ([#343](https://github.com/vuejs/router/issues/343)) ([5cb209f](https://github.com/vuejs/router/commit/5cb209f3bb53ac0ddf62152f695da610facf4724))
- **guards:** wip context support in multi apps ([34d7390](https://github.com/vuejs/router/commit/34d7390b946644a128ab6fd03fd821a91fd4782c))

# [4.0.0-beta.2](https://github.com/vuejs/router/compare/v4.0.0-beta.1...v4.0.0-beta.2) (2020-07-07)

Fix build cache issues

# [4.0.0-beta.1](https://github.com/vuejs/router/compare/v4.0.0-alpha.14...v4.0.0-beta.1) (2020-07-03)

### Bug Fixes

- **hash:** manual changes should trigger a navigation ([93891ab](https://github.com/vuejs/router/commit/93891abf02fc24d66c6f43926a28f275560fb714)), closes [#346](https://github.com/vuejs/router/issues/346)
- **router-link:** add missing prop custom in jsx ([c6274ae](https://github.com/vuejs/router/commit/c6274aeaf5ad4ba4f97c82aad3e1819ef20f5d69))
- **router-view:** preserve keep-alive route guard this context ([#344](https://github.com/vuejs/router/issues/344)) ([994c073](https://github.com/vuejs/router/commit/994c073fd90add30bf16b5268332277f8b082a74))
- **warn:** warn when RouterView is wrapped with transition ([e4b3fbe](https://github.com/vuejs/router/commit/e4b3fbe8b799b6621537afe365267a18eab9d3cd))

### Code Refactoring

- **history:** simplify location as a string ([10a071c](https://github.com/vuejs/router/commit/10a071c85c62b6674929162aa36220bd8c167f27))
- **router:** remove history property ([aba3a3f](https://github.com/vuejs/router/commit/aba3a3f3a0d860f76d75938ae09616a329c7c13c))

### Features

- **guards:** next callback beforeRouteEnter ([d9dad0b](https://github.com/vuejs/router/commit/d9dad0b9467fee9478406899043ee35f30cdf1fb))

### BREAKING CHANGES

- **router:** the history property was marked as internal already. Since we
  need to pass the history instance to the router, we always have access to it,
  differently from Vue Router 3 where the history was instantiated internally.
  The history API was also internal (it wasn't documented), so this change
  shouldn't be a problem as people shouldn't be relying on `router.history` in
  their apps. If you think this property is needed, please open an issue to
  discuss the use case. Note it's already accessible as you have to create it:

```js
export const history = createWebHistory()
export const router = createRouter({ history, routes: [] })
```

- **history:** HistoryLocation is just a string now. It was pretty much an
  internal property but it could be used inside `history.state`. It used to be an
  object `{ fullPath: '/the-url' }`. And it's now just the `fullPath` property.

# [4.0.0-alpha.14](https://github.com/vuejs/router/compare/v4.0.0-alpha.13...v4.0.0-alpha.14) (2020-07-01)

### Bug Fixes

- **hash:** use relative links in hash mode ([32c9590](https://github.com/vuejs/router/commit/32c9590db89e69c8f7c61905a5eaf19df2054e42)), closes [#342](https://github.com/vuejs/router/issues/342)
- **query:** do not normalize query with custom stringifyQuery ([ea65066](https://github.com/vuejs/router/commit/ea65066e8511d8320ad8de37b32ea9a8028fa9d5)), closes [#328](https://github.com/vuejs/router/issues/328)
- **query:** isSameRouteLocation compares queries by string ([6e1f0ea](https://github.com/vuejs/router/commit/6e1f0eacf60c7e3d465dd0af68f79dc649269b17)), closes [#328](https://github.com/vuejs/router/issues/328)

### Features

- **redirect:** allow redirect on routes witch children ([e57b875](https://github.com/vuejs/router/commit/e57b875dd9d375778a847627434803f4ec79a818))
- **router:** support multiple apps at the same time ([565ec9d](https://github.com/vuejs/router/commit/565ec9d489b4aad347ee466b781ca85aff76bf2d))

# [4.0.0-alpha.13](https://github.com/vuejs/router/compare/v4.0.0-alpha.12...v4.0.0-alpha.13) (2020-06-18)

### Bug Fixes

- allow arbitrary selectors starting with # ([14b859d](https://github.com/vuejs/router/commit/14b859dfa6fa5ccefe42c6f834ddd24dd9921a1b))
- use assign to align with Vue browser support ([#311](https://github.com/vuejs/router/issues/311)) ([f80b670](https://github.com/vuejs/router/commit/f80b670d4dac30323221fcb2f93137ffd874c51b)), closes [#304](https://github.com/vuejs/router/issues/304)
- **hash:** use location.pathname ([0078147](https://github.com/vuejs/router/commit/007814745dd98bb8cfa53f44d5c308193b2fbb60)), closes [#261](https://github.com/vuejs/router/issues/261)
- **matcher:** correct check when removing existing records on add ([2c267f5](https://github.com/vuejs/router/commit/2c267f5aceec899c84514571e4fa75dc61441ed4))
- **matcher:** override records by name when adding ([07100fc](https://github.com/vuejs/router/commit/07100fc1386fb636da3eb1c8196a36f6538eb91f))
- **scroll:** avoid reusing scroll position ([dfc1fb3](https://github.com/vuejs/router/commit/dfc1fb34a761138a3390ccd5a8a042863018222a))

### Features

- **scroll:** allow passing behavior option ([12e9209](https://github.com/vuejs/router/commit/12e92094df46129ddf75d0fa8e3d9816644200de))
- **scroll:** replace selector with el ([ab8a01c](https://github.com/vuejs/router/commit/ab8a01c0a6eda1bafc293b39cb6c77ed10fb359e))
- **warn:** warn if component is a promise ([4b2bfa8](https://github.com/vuejs/router/commit/4b2bfa80cd3440441d71e690ca85d0532a4b8428))
- **warn:** warn when routes are not found ([#279](https://github.com/vuejs/router/issues/279)) ([d125356](https://github.com/vuejs/router/commit/d125356e0f67f906f5f602f0b485f9e1e4f5bf51))
- allow props for named views ([dbe2344](https://github.com/vuejs/router/commit/dbe2344af5fed39aa4aa8fbfe48b195580d9538b))
- **warn:** warn multiple params with same name ([5c8cd6e](https://github.com/vuejs/router/commit/5c8cd6e8ae1223e9871252cc617b19424f01c5c2))

### BREAKING CHANGES

- **scroll:** this change follows the RFC at
  <https://github.com/vuejs/rfcs/pull/176>:

- `selector` is renamed into `el`
- `el` also accepts an `Element`
- `left` and `top` are passed along `el` instead of inside an object
  passed as `offset`

- **scroll:** `scrollBehavior` doesn't accept an object with `x` and `y`
  coordinates anymore. Instead it accepts an object like
  [`ScrollToOptions`](https://developer.mozilla.org/en-US/docs/Web/API/ScrollToOptions)
  with `left` and `top` properties. You can now also pass the
  [`behavior`](https://developer.mozilla.org/en-US/docs/Web/API/ScrollToOptions/behavior)
  property to enable smooth scrolling in most browsers.
- It is now necessary to escape id selectors like
  explained at <https://mathiasbynens.be/notes/css-escapes>. This was
  necessary to allow selectors like `#container > child`.

# [4.0.0-alpha.12](https://github.com/vuejs/router/compare/v4.0.0-alpha.11...v4.0.0-alpha.12) (2020-05-19)

### Bug Fixes

- **hash:** allow base with non trailing slash ([f5cc050](https://github.com/vuejs/router/commit/f5cc0505f9e0cc30ff94e362ceb24d300afd684d)), closes [#247](https://github.com/vuejs/router/issues/247)
- prevent error on initial navigation to //invalid ([e72e4ba](https://github.com/vuejs/router/commit/e72e4ba1cc7b80aa44d3958db259d9e3a351d0fd))

### Features

- **warn:** warn multiple leading slashes ([87c5e53](https://github.com/vuejs/router/commit/87c5e53b43c218c83f9db986ac7538d74525ea5b))

### BREAKING CHANGES

- **hash:** When providing a base for hash histories, it is now necessary
  to include a trailing slash to create a url that starts with `/#/`, otherwise it
  will result in a url starting with `#/`. This allows users to use the routing
  system directly in simple files without needing to configure a server at all:
  - `https://example.com/file.html` + `base: 'file.html` will produce a final
    url of `https://example.com/file.html#/`
  - `https://example.com/folder` + `base: 'folder` will produce a final url of
    `https://example.com/folder#/`
  - `https://example.com/folder` + `base: 'folder/` will produce a final url of
    `https://example.com/folder/#/`

# [4.0.0-alpha.11](https://github.com/vuejs/router/compare/v4.0.0-alpha.10...v4.0.0-alpha.11) (2020-05-12)

### Bug Fixes

- **scroll:** change scrollRestoration if scrollBehavior is provided ([5cf2e61](https://github.com/vuejs/router/commit/5cf2e611de2477e92699121573cb162ff98a7b8d))
- match base in a non-sensitive way ([7087bbc](https://github.com/vuejs/router/commit/7087bbc9c479f2955381d8a823a3ef8f9eed7b5a))
- **router:** allow multiple router instance ([24d3d49](https://github.com/vuejs/router/commit/24d3d49babcdea751f4c4e7e9a87625f8744a122))
- **router:** unique first navigation with multi app ([33172af](https://github.com/vuejs/router/commit/33172aff03b7c302699753a8abe5750094bdde26))

### Features

- **types:** export NavigationGuardNext ([#229](https://github.com/vuejs/router/issues/229)) ([888bf4d](https://github.com/vuejs/router/commit/888bf4df33d718d74e5835e99d0f1ac4ce3a0ccf))
- explicit injection symbols in dev mode ([#228](https://github.com/vuejs/router/issues/228)) ([fab88ee](https://github.com/vuejs/router/commit/fab88ee261c49b739545918deab583757aab561e))
- support jsx and tsx for RouterLink and RouterView ([1d3dce3](https://github.com/vuejs/router/commit/1d3dce3106af700fc95a403f1c229644fe8d85b8)), closes [#226](https://github.com/vuejs/router/issues/226)
- **router:** allow functional components for routes ([096d864](https://github.com/vuejs/router/commit/096d86498e954345c6bd4d8e82fe54c37d3f869b))
- **scroll:** scroll to the same location like regular links ([5f22d4f](https://github.com/vuejs/router/commit/5f22d4fa39171906802cc20ada00ec57bdfce880))
- **warn:** warn if next was called multiple times ([dce2612](https://github.com/vuejs/router/commit/dce2612e495b1d5789cd993a54d24599967a8cf4))

# [4.0.0-alpha.10](https://github.com/vuejs/router/compare/v4.0.0-alpha.9...v4.0.0-alpha.10) (2020-05-05)

### Bug Fixes

- **scroll:** do not restore on push ([3f79195](https://github.com/vuejs/router/commit/3f7919585117048c379b6dee8af1cc1de5996af0))

### Features

- **warn:** warn invalid hash ([fcf2365](https://github.com/vuejs/router/commit/fcf2365556dffa87153c13d31a684070f123ea0e))
- allow numbers as params ([ef0920a](https://github.com/vuejs/router/commit/ef0920a86574bca10836214015c2317ed11a29b7)), closes [#206](https://github.com/vuejs/router/issues/206)
- **router:** allow global router classes ([388735b](https://github.com/vuejs/router/commit/388735bc752852e2a9a24f971207fd81fae45fcf))
- **router:** go, back and forward can be awaited ([eb87757](https://github.com/vuejs/router/commit/eb87757ed189958c8c9955a10ece9306fa99f6d8))
- **warn:** detect missing param in nested absolute paths ([f5b5949](https://github.com/vuejs/router/commit/f5b59493a4e27bf07bd5a0d2e109bc6750f6f1a9))
- **warn:** warn for invalid path+params and redirect ([91f4de9](https://github.com/vuejs/router/commit/91f4de9aab99231fb39ed4cc5b4052979afda216))
- **warn:** warn missing params in alias ([186e275](https://github.com/vuejs/router/commit/186e2755ec0488ff80bdde11a53b0ddc9ee9fc03))
- **warn:** warn when params are provided alongside path ([8a8ddf1](https://github.com/vuejs/router/commit/8a8ddf1a5e5f2d29733da4fe25e4ddb447b0df30))

# [4.0.0-alpha.9](https://github.com/vuejs/router/compare/v4.0.0-alpha.8...v4.0.0-alpha.9) (2020-04-29)

- Removed sourcemaps from build

# [4.0.0-alpha.8](https://github.com/vuejs/router/compare/v4.0.0-alpha.7...v4.0.0-alpha.8) (2020-04-29)

### Bug Fixes

- default matcher options ([cea397b](https://github.com/vuejs/router/commit/cea397b7402cd27ff06013f846bf35966aff6952))
- **guards:** preserve navigation options when redirecting ([9effd81](https://github.com/vuejs/router/commit/9effd816c51b58cb1103d878799aed6992f78454))
- **html5:** correctly preserve current history.state ([0586394](https://github.com/vuejs/router/commit/05863948ee86e0f1c9c9ec31c02ad7af17923743)), closes [#180](https://github.com/vuejs/router/issues/180)
- **link:** make alias of empty child active ([cfe5993](https://github.com/vuejs/router/commit/cfe5993332cc7dc94c5de2f2edb7f2e15c9b7049))
- encode hash ([85bb7e1](https://github.com/vuejs/router/commit/85bb7e11b1a4326f5048a823ae7d49654b308cdd))
- **link:** preserve the alias path ([fffa585](https://github.com/vuejs/router/commit/fffa58585ac89e9fb6b648e61e499a9ee3a9e217))
- **matcher:** merge params ([d8a6b25](https://github.com/vuejs/router/commit/d8a6b2591ac2e37388fb7f4ce8c70922389cedb5)), closes [#189](https://github.com/vuejs/router/issues/189)
- **router:** make redirect relative to target location ([e878e91](https://github.com/vuejs/router/commit/e878e91af217fde6d2e934857ce895e7abbd5920))
- **router:** preserve navigation options with redirects ([9732758](https://github.com/vuejs/router/commit/9732758d076eef252f2940ffa44e44fa94e794a0))
- **view:** render slot with no match ([5873296](https://github.com/vuejs/router/commit/5873296ec96df15f13b0cf02b685ebb36f4e0a41))

### Code Refactoring

- Link and View renamed to RouterLink and RouterView ([030bbc4](https://github.com/vuejs/router/commit/030bbc4c3f68d29a9e9d23ee01603394427427a3))

### Features

- **link:** make empty child active with adjacent children ([4b813b1](https://github.com/vuejs/router/commit/4b813b1ec387f8be9506f1400b7e83fd5794c7af))
- **router:** add global pathOptions ([7383564](https://github.com/vuejs/router/commit/73835649f450ffc378b906c72aa5ae8a6a03feb2))
- add navigation duplicated failure ([9570416](https://github.com/vuejs/router/commit/9570416c75f904a172af07bcf10956fe3385ec13))
- add onBeforeRouteUpdate ([96c9503](https://github.com/vuejs/router/commit/96c95035653a52f94781808fccbf262a02a3cd79))
- resolve relative paths ([eae833e](https://github.com/vuejs/router/commit/eae833e0fc1c8e549f2b4cd47b3dcb90484d17d5))
- **router:** add back,forward,go ([5e927b5](https://github.com/vuejs/router/commit/5e927b5ab8a09c2941edbec7c6af145323c6d3eb))
- **router:** add beforeResolve ([9697134](https://github.com/vuejs/router/commit/9697134c05f0f4c6fde48a773880946074e95666))
- **scroll:** handle scroll on reload ([617f131](https://github.com/vuejs/router/commit/617f131d2473952072f345000c3d43556dfe9761))

### Performance Improvements

- use index access for strings ([971fea4](https://github.com/vuejs/router/commit/971fea415fcce84ce86d8ace67b65115af3b7ac2))

### BREAKING CHANGES

- exported components Link and View have been renamed to be
  include the _Router_ prefix and to have the same export name as their component
  name

# [4.0.0-alpha.7](https://github.com/vuejs/router/compare/v4.0.0-alpha.6...v4.0.0-alpha.7) (2020-04-17)

### Features

- add `$route` and `$router` types ([a4f80aa](https://github.com/vuejs/router/commit/a4f80aaaafb1bf29a3f4d992e8c6a2bec0f70d62))
- add guards types ([c7ccd5a](https://github.com/vuejs/router/commit/c7ccd5a0e67d88467fc661474308fbdf55b947ec))
- refactor navigation to comply with vuejs/rfcs[#150](https://github.com/vuejs/router/issues/150) ([290c3be](https://github.com/vuejs/router/commit/290c3be1f6cb476016f23b77d6fc49987dd84751))

### BREAKING CHANGES

- This follows the RFC at <https://github.com/vuejs/rfcs/pull/150>
  Summary: `router.afterEach` and `router.onError` are now the global equivalent of
  `router.push`/`router.replace` as well as navigation through the interface
  (`history.go()`). A navigation only rejects if there was an unexpected error.
  A navigation failure will still resolve the promise returned by `router.push`
  and be exposed as the resolved value.

# [4.0.0-alpha.6](https://github.com/vuejs/router/compare/v4.0.0-alpha.5...v4.0.0-alpha.6) (2020-04-17)

### Bug Fixes

- **history:** allow base with / and base tag ([d7c71b5](https://github.com/vuejs/router/commit/d7c71b55ee4a11ecaf3a72f25eb126d118829d3f)), closes [#164](https://github.com/vuejs/router/issues/164)
- **history:** allow hash history with no origin ([760d216](https://github.com/vuejs/router/commit/760d21672051b6338d40f2cdfdac80dc16209e13)), closes [#163](https://github.com/vuejs/router/issues/163)
- **scroll:** only apply on browser ([cf53192](https://github.com/vuejs/router/commit/cf53192b77d619b1e43c8decda76d4083d9c17ea))
- revert history navigation if navigation is cancelled ([d8a0d11](https://github.com/vuejs/router/commit/d8a0d117dbede9b177f06c8ebab201d12dfca0c0))

### Code Refactoring

- **router:** merge createHref into resolve ([66b2db9](https://github.com/vuejs/router/commit/66b2db95b6b73433dc3abbe6c6f7f07959429d78))

### Features

- add this.\$route ([92dc18d](https://github.com/vuejs/router/commit/92dc18d448ffeb57d9b3f3b303b8ec2991175eb5))
- add this.\$router ([1807f30](https://github.com/vuejs/router/commit/1807f301053ac93db1e50991f67dcf532990d5c9))
- **scroll:** handle scroll on popstate ([181efe9](https://github.com/vuejs/router/commit/181efe9f29a200b03e2d8f4759e7854047936824))
- merge meta fields ([72a052f](https://github.com/vuejs/router/commit/72a052fdf4a198e3ac72779f1b7b8b80d0ac018d))
- **guards:** support errors in navigation guards ([23ed08d](https://github.com/vuejs/router/commit/23ed08d983f308b7b118f2a235e58d29bf1994ec))
- **router:** hasRoute ([ca02444](https://github.com/vuejs/router/commit/ca02444c91c8f6b21caf6a71dee5d0f2e3f7e51b))

### Reverts

- Revert "test: only call browser.end on the last test" ([d3221f1](https://github.com/vuejs/router/commit/d3221f16978186b09531f7ea0cb5b92b20147181))

### BREAKING CHANGES

- **router:** createHref is removed from the router. Instead, resolve
  returns a location object with the corresponding `href` property

# [4.0.0-alpha.5](https://github.com/vuejs/router/compare/v4.0.0-alpha.4...v4.0.0-alpha.5) (2020-04-08)

### Bug Fixes

- **link:** not active when matched is empty ([acd644d](https://github.com/vuejs/router/commit/acd644db70793da7719b321b2dcdd537ec358f9c))
- check query and hash when navigating ([3862ad9](https://github.com/vuejs/router/commit/3862ad924bbc734a835577c3a3c71bc3550db29c))
- ignore order of keys in query and params ([643bd15](https://github.com/vuejs/router/commit/643bd15ceaf9d6314434b15b169171b599b58e1c))
- skip initial guards with static redirect ([c76bb93](https://github.com/vuejs/router/commit/c76bb938a2c9a1790be98b6ce44ccd153a342141))
- **types:** add missing exported types ([ec241f7](https://github.com/vuejs/router/commit/ec241f7a93107815d9ffd25d36cbf00b47cb7318)), closes [#147](https://github.com/vuejs/router/issues/147)

### Features

- allow symbols as route record name ([f42ab3f](https://github.com/vuejs/router/commit/f42ab3fecfaecddcef0ccf8bb0f7f44ca24d6160))
- **link:** activeClass and exactActiveClass props ([d53b383](https://github.com/vuejs/router/commit/d53b3832b50131cb83b8c567015780e60addb6c8))
- **link:** allow `custom` prop ([874510b](https://github.com/vuejs/router/commit/874510be69c3b068970e8a90ae251cf487d6acf9))

### BREAKING CHANGES

- Renamed types by removing suffix Normalized and using Raw instead
  - `RouteLocation` -> `RouteLocationRaw`
  - `RouteLocationNormalized` -> `RouteLocation`
  - `RouteLocationNormalized` is now a location that can be displayed (not a static redirect)
  - `RouteLocationNormalizedResolved` -> `RouteLocationNormalizedLoaded`
  - `RouteRecord` -> `RouteRecordRaw`
  - `RouteRecordNormalized` -> `RouteRecord`
  - `RouteRecordNormalized` is now a record that is not a static redirect

# [4.0.0-alpha.4](https://github.com/vuejs/router/compare/v4.0.0-alpha.3...v4.0.0-alpha.4) (2020-03-28)

### Bug Fixes

- **history:** use current history state when replacing ([5d80209](https://github.com/vuejs/router/commit/5d802094923851102557bfb2583835cc135e16b8))
- export more types ([1583d48](https://github.com/vuejs/router/commit/1583d480fff2da1caa35c2dd7892c36b57dad734)), closes [#137](https://github.com/vuejs/router/issues/137)
- **guards:** free instances only if navigation is confirmed ([d0514e1](https://github.com/vuejs/router/commit/d0514e192839c54c4181f80286602e9d37459f4d))
- **hash:** fix base position for hash routing ([ba40b8f](https://github.com/vuejs/router/commit/ba40b8f0cf2d6d85533e0e7e7daaadd088298f19))
- initial location with base ([d05208b](https://github.com/vuejs/router/commit/d05208b6c9457931bda8205ba6d9f1d5e39a54c7))
- **router:** prevent duplicated navigation on aliases ([e825586](https://github.com/vuejs/router/commit/e82558684c0b6b688065032df65604b2c245d395))

### Features

- allow passing state to history ([ac1c96f](https://github.com/vuejs/router/commit/ac1c96f176dcad8aac03a86a1dccfbaab4b66520))
- improve route access ([baf266c](https://github.com/vuejs/router/commit/baf266cd1bd6cafd32d244f185e340bee10af32c))
- **history:** expose state on html5 ([3f83607](https://github.com/vuejs/router/commit/3f83607c8798960f49cdb5eed8fdfe8adc52fabf))
- **matcher:** remove aliases alongside the original record ([26b71b2](https://github.com/vuejs/router/commit/26b71b285b743ab8af94b9297fa7037872ae0de6))
- **router:** support custom parseQuery and stringifyQuery ([#136](https://github.com/vuejs/router/issues/136)) ([5dce7bc](https://github.com/vuejs/router/commit/5dce7bcbfbb4a80bd1edbe061a250fa646f2afd7))
- **view:** add props option as boolean ([7fe1e7d](https://github.com/vuejs/router/commit/7fe1e7dc7406bddd0924bf7f01709b9113582472))
- **view:** allow passing props as a function ([494fc5e](https://github.com/vuejs/router/commit/494fc5efb6add93c68ed467bb9a8dc7b3b149fff))
- **view:** useView to customize router-view ([06b0c34](https://github.com/vuejs/router/commit/06b0c34ee5018aa9d76c0bfcd32ff2c12cd94277))
- allow true in `next` ([d76c6aa](https://github.com/vuejs/router/commit/d76c6aae115110e2d9c4c072748bd9403080c8bd))
- invoke guards with the right context ([7053413](https://github.com/vuejs/router/commit/7053413c93bc715d5c2179378367dc12f60a118d))
- lazy loading ([6ecdc70](https://github.com/vuejs/router/commit/6ecdc70baa6361b8614368196ff2652560b6a0ba))
- **view:** allow props as object in record ([fd4dc06](https://github.com/vuejs/router/commit/fd4dc0630bdf856f972ed6e9020b70a70ac582b4))

### BREAKING CHANGES

- `useRoute` now retrieves a reactive RouteLocationNormalized instead of a Ref<RouteLocationNormalized>.
  This means there is no need to use `.value` when accessing the route. You still need to wrap it with `toRefs` if you want to expose parts of the route:

  ```js
  setup () {
    return { params: toRefs(useRoute()).params }
  }
  ```

# [4.0.0-alpha.3](https://github.com/vuejs/router/compare/v4.0.0-alpha.2...v4.0.0-alpha.3) (2020-03-14)

### Bug Fixes

- add missing type definitions

# [4.0.0-alpha.2](https://github.com/vuejs/router/compare/v4.0.0-alpha.1...v4.0.0-alpha.2) (2020-03-14)

### Bug Fixes

- **history:** correct url when replacing current location ([704b45e](https://github.com/vuejs/router/commit/704b45ea52b10099a765c93ced37d03393a72d17))
- **link:** allow attrs to override behavior ([4cae9db](https://github.com/vuejs/router/commit/4cae9dbede993a79577691e1df4444a8fe5ca3a0))
- **link:** allow custom classes ([#134](https://github.com/vuejs/router/issues/134)) ([392c295](https://github.com/vuejs/router/commit/392c295552e5b7dbe1d494c1c3168571e3339153)), closes [#133](https://github.com/vuejs/router/issues/133)
- **link:** navigate to the alias path ([3284110](https://github.com/vuejs/router/commit/328411079e1aa8a5dc3903ae76a55d634946d9fd))
- **link:** non active repeatable params ([0ccbc1e](https://github.com/vuejs/router/commit/0ccbc1e9af07a30a149ab14c007f63cbc35a8126))

### Features

- add aliasOf to normalized records ([d9f3174](https://github.com/vuejs/router/commit/d9f31748802c39572254691108b0667cfd40e911))
- handle active/exact in Link ([6f49dce](https://github.com/vuejs/router/commit/6f49dcea35a63785ae08d08787913ab8391cae67))
- **matcher:** link aliases to their original record ([e9eb648](https://github.com/vuejs/router/commit/e9eb6481e21de61080a96f66fbd8640157d0fd27))

# [4.0.0-alpha.1](https://github.com/vuejs/router/compare/v4.0.0-alpha.0...v4.0.0-alpha.1) (2020-02-26)

### Code Refactoring

- rename createHistory and createHashHistory ([7dbebb6](https://github.com/vuejs/router/commit/7dbebb6e2d75ab4aa77019712f2ed251ad62464f))

### Features

- add dynamic routing at router level ([a7943c6](https://github.com/vuejs/router/commit/a7943c64383bced7ff90ae92c0498827acdb71f6))

### BREAKING CHANGES

- `createHistory` is now named `createWebHistory`.
  `createHashHistory` is now named `createWebHashHistory`.

  Both createHistory and createHashHistory are renamed to
  better reflect that they must be used in a browser environment while
  createMemoryHistory doesn't.

# [4.0.0-alpha.0](https://github.com/vuejs/router/compare/v0.0.11...v4.0.0-alpha.0) (2020-02-26)

## Known issues

### Breaking changes compared to `vue-router@3.x`

- `mode: 'history'` -> `history: createHistory()`
- Catch all routes (`/*`) must now be defined using a parameter with a custom regex: `/:catchAll(.*)`

### Missing features

- `keep-alive` is not yet supported
- Partial support of per-component navigation guards. No `beforeRouteEnter` yet
