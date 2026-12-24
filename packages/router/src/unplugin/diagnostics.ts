import { createConsoleReporter, defineDiagnostics } from 'nostics'

/**
 * Build-time diagnostics catalog for the Vue Router unplugin (file-based
 * routing). These run in Node during the build, so they are not `__DEV__`
 * guarded and are reported on every build.
 *
 * `why` keeps the original warning text (so existing substring assertions keep
 * matching); the `VUE_ROUTER_B####` code identifies the source, so messages do not
 * repeat a `[vue-router]` prefix. Codes are permanent: never rename or reuse.
 */
export const diagnostics = /*#__PURE__*/ defineDiagnostics({
  // docsBase: code => `https://router.vuejs.org/errors/${code.toLowerCase()}`,
  // TODO: could use the ansi reporter probably
  reporters: [/*#__PURE__*/ createConsoleReporter()],
  codes: {
    // --- core/definePage.ts ---
    VUE_ROUTER_B0001: {
      why: (p: { filename: string; message: string }) =>
        `In file "${p.filename}": Failed to process definePage: ${p.message}`,
      fix: 'Fix the syntax error in the definePage() macro of this file.',
    },
    VUE_ROUTER_B0002: {
      why: (p: { filename: string; message: string }) =>
        `In file "${p.filename}": ${p.message}`,
      fix: 'Avoid referencing <script setup> bindings inside definePage(); pass static values instead.',
    },
    VUE_ROUTER_B0003: {
      why: (p: { filename: string; message: string }) =>
        `In file "${p.filename}": Failed to extract definePage info: ${p.message}`,
      fix: 'Fix the syntax error in the definePage() macro of this file.',
    },
    VUE_ROUTER_B0004: {
      why: (p: { filename: string }) =>
        `route name must be a string literal or false. Found in file "${p.filename}".`,
      fix: 'Use a string literal or `false` for the route `name`.',
    },
    VUE_ROUTER_B0005: {
      why: (p: { filename: string }) =>
        `route path must be a string literal. Found in file "${p.filename}".`,
      fix: 'Use a string literal for the route `path`.',
    },
    VUE_ROUTER_B0006: {
      why: (p: { paramName: string; type: string }) =>
        `Unrecognized default value in definePage() for query param "${p.paramName}". Typeof value: "${p.type}". This is a bug or a missing type of value, open an issue on https://github.com/vuejs/router and provide the definePage() code.`,
      fix: 'Report a reproduction at https://github.com/vuejs/router with the definePage() code.',
    },
    VUE_ROUTER_B0007: {
      why: (p: { filename: string }) =>
        `route alias must be a string literal or an array of string literals. Found in file "${p.filename}".`,
      fix: 'Use a string literal or an array of string literals for the route `alias`.',
    },
    VUE_ROUTER_B0008: {
      why: (p: { found: string; filename: string }) =>
        `route alias array must only contain string literals. Found "${p.found}" in file "${p.filename}".`,
      fix: 'Only use string literals inside the route `alias` array.',
    },
    VUE_ROUTER_B0040: {
      why: (p: { filename: string }) =>
        `Unsupported dynamic property in definePage() in file "${p.filename}": spreads and non-literal computed keys are ignored.`,
      fix: 'Use explicit static keys instead of spreads or computed keys so definePage() can be read at build time.',
    },
    VUE_ROUTER_B0020: {
      why: (p: { filename: string }) =>
        `duplicate definePage() call in file "${p.filename}". Only the first one is used, the rest are ignored.`,
      fix: 'A file can only have one definePage() call. Merge them into a single definePage() call.',
    },

    // --- options.ts ---
    VUE_ROUTER_B0009: {
      why: (p: { ext: string }) =>
        `Invalid extension "${p.ext}". Extensions must start with a dot.`,
      fix: 'Prefix the extension with a dot, e.g. ".vue".',
    },

    // --- core/extendRoutes.ts ---
    VUE_ROUTER_B0039: {
      why: (p: { key: string; filePath: string }) =>
        `route.meta["${p.key}"] is read at build time, but its value in the definePage() of "${p.filePath}" only exists at runtime.`,
      fix: 'Use a literal value (string, number, boolean, null, or an array or object of them), or set it with extendRoute().',
    },
    VUE_ROUTER_B0034: {
      why: (p: { routePath: string; fullPath: string }) =>
        `insertFile("${p.routePath}") received an absolute path, but it must be relative to "${p.fullPath}".`,
      fix: (p: { routePath: string }) =>
        `Remove the leading "/" from "${p.routePath}".`,
    },
    VUE_ROUTER_B0035: {
      why: (p: { routePath: string }) =>
        `Cannot use "${p.routePath}" at the root of the routes folder: the root is not a route and cannot have a parent component.`,
      fix: 'Move the file into a route folder (e.g. "admin/_parent.vue") or a group folder (e.g. "(group)/_parent.vue").',
    },
    VUE_ROUTER_B0037: {
      why: (p: {
        paramName: string
        paramType: 'query' | 'hash'
        fullPath: string
      }) =>
        `The default value of the ${p.paramType} param "${p.paramName}" in route "${p.fullPath}" must be JSON serializable.`,
      fix: 'Use a string, number, boolean, null, array, or plain object as the default value.',
    },

    // --- core/treeNodeValue.ts ---
    VUE_ROUTER_B0010: {
      why: (p: { segment: string }) =>
        `Segment "${p.segment}" is missing the closing ")". It will be treated as a static segment.`,
      fix: 'Add the closing ")" to the dynamic segment.',
    },
    VUE_ROUTER_B0011: {
      why: (p: { segment: string }) =>
        `Invalid parameter in path "${p.segment}": parameter name cannot be empty. Using default name "pathMatch" for ':()'.`,
      fix: 'Give the parameter a name, e.g. ":id".',
    },
    VUE_ROUTER_B0021: {
      why: (p: {
        paramName: string
        segment: string
        filenameParser: string
        declaredParser: string
      }) =>
        `param "${p.paramName}" declares a parser twice in "${p.segment}": "${p.filenameParser}" in the file name and "${p.declaredParser}" in \`params.path\`. Keeping "${p.declaredParser}".`,
      fix: 'Remove one of the two parsers.',
    },
    VUE_ROUTER_B0023: {
      why: (p: {
        paramName: string
        segment: string
        re: string
        reason: string
      }) =>
        `Invalid custom regexp /${p.re}/ for param "${p.paramName}" in "${p.segment}": ${p.reason}. Using the default regexp.`,
      fix: 'Fix the `re` option of the param in `params.path`.',
    },
    VUE_ROUTER_B0024: {
      why: (p: { paramName: string; segment: string; re: string }) =>
        `Custom regexp /${p.re}/ for repeatable param "${p.paramName}" in "${p.segment}" can match "/". Each value is not checked against the regexp after the path is split.`,
      fix: 'Exclude "/" from the regexp, e.g. use `[^/]` instead of `.`.',
    },
    VUE_ROUTER_B0025: {
      why: (p: {
        paramName: string
        segment: string
        pathRe: string
        declaredRe: string
      }) =>
        `param "${p.paramName}" declares a regexp twice in "${p.segment}": /${p.pathRe}/ in \`path\` and /${p.declaredRe}/ in \`params.path\`. Keeping /${p.declaredRe}/.`,
      fix: 'Remove the regexp from `path`, e.g. use ":id" instead of ":id(...)".',
    },
    VUE_ROUTER_B0027: {
      why: (p: {
        paramName: string
        segment: string
        validParamName: string
      }) =>
        `Invalid param name "${p.paramName}" in "${p.segment}": only letters, digits, and "_" are allowed. Using "${p.validParamName}" instead.`,
      fix: 'Rename the param to only use letters (a-z, A-Z), digits (0-9), and "_".',
    },
    VUE_ROUTER_B0028: {
      why: (p: { segment: string }) => `Empty param name in "${p.segment}".`,
      fix: 'Give the param a name with letters (a-z, A-Z), digits (0-9), and "_", e.g. "[id]".',
    },
    VUE_ROUTER_B0029: {
      why: (p: { paramName: string; segment: string }) =>
        `Repeatable param "${p.paramName}" in "${p.segment}" is not a whole path segment. This is not supported.`,
      fix: 'Put the repeatable param in its own segment, e.g. "users/[ids]+" or "users.[ids]+".',
    },
    VUE_ROUTER_B0041: {
      why: (p: { paramName: string; segment: string }) =>
        `\`params.path\` declares "${p.paramName}", but it is not a param of "${p.segment}". It is ignored.`,
      fix: 'Check the param name. Declare the param of a folder in the `_parent.vue` file of the folder, and the param of a parent page in that page.',
    },

    // --- core/tree.ts ---
    VUE_ROUTER_B0043: {
      why: (p: { path: string }) =>
        `The path "${p.path}" has an invalid custom regexp.`,
      fix: 'Fix the regexp. Escape each ")" inside it, e.g. ":lang((?:en|fr\\\\)-x)".',
    },

    // --- core/customBlock.ts ---
    VUE_ROUTER_B0012: {
      why: (p: { type: string; filePath: string; message: string }) =>
        `Invalid JSON5 format of <${p.type}> content in ${p.filePath}\n${p.message}`,
      fix: 'Fix the JSON5 syntax in the route custom block.',
    },
    VUE_ROUTER_B0013: {
      why: (p: { type: string; filePath: string; message: string }) =>
        `Invalid JSON format of <${p.type}> content in ${p.filePath}\n${p.message}`,
      fix: 'Fix the JSON syntax in the route custom block.',
    },
    VUE_ROUTER_B0014: {
      why: (p: { type: string; filePath: string; message: string }) =>
        `Invalid YAML format of <${p.type}> content in ${p.filePath}\n${p.message}`,
      fix: 'Fix the YAML syntax in the route custom block.',
    },
    VUE_ROUTER_B0015: {
      why: (p: { lang: string; type: string; filePath: string }) =>
        `Language "${p.lang}" for <${p.type}> is not supported. Supported languages are: json5, json, yaml, yml. Found in ${p.filePath}.`,
      fix: 'Use one of the supported languages: json5, json, yaml, yml.',
    },

    // VUE_ROUTER_B0016: retired (removed duplicated encoding.ts), do not reuse

    // --- codegen/generateRouteParams.ts ---
    VUE_ROUTER_B0017: {
      why: (p: { fullPath: string; path: string }) =>
        `A parameter without a name was found in the route "${p.fullPath}" in segment "${p.path}".`,
      fix: 'Report a reproduction at https://github.com/vuejs/router.',
    },

    // --- codegen/generateParamParsers.ts ---
    VUE_ROUTER_B0018: {
      why: (p: { filename: string; source: string }) =>
        `Cannot statically determine if "parser" is raw in "${p.filename}" because it is re-exported from "${p.source}". The generated route param types may be incorrect. Define the parser inline in this file with \`defineParamParser\`/\`defineParamParserRaw\` instead of re-exporting it.`,
      fix: 'Define the parser inline with `defineParamParser`/`defineParamParserRaw` instead of re-exporting it.',
    },
    VUE_ROUTER_B0019: {
      why: (p: { parser: string; fullPath: string }) =>
        `Parameter parser "${p.parser}" not found for route "${p.fullPath}".`,
      fix: 'Define the param parser or use one of the native parsers.',
    },

    // --- codegen/compilePathMatcher.ts ---
    VUE_ROUTER_B0031: {
      why: (p: { parser: string; path: string }) =>
        `Custom param parser "${p.parser}" in "${p.path}" needs the \`paramParsers\` option of compile...Matcher() functions. The param has no parser.`,
      fix: 'Pass the custom parsers in the `paramParsers` option or use a native parser (int, bool).',
    },

    // --- codegen/generateRouteResolver.ts ---
    VUE_ROUTER_B0026: {
      why: (p: { path: string; filePath: string; childFilePaths: string }) =>
        `The group file "${p.filePath}" and its children ${p.childFilePaths} match the same path "${p.path}". The resolver order between them is not defined.`,
      fix: (p: { group: string }) =>
        `Rename the group file to "${p.group}/_parent.vue" so only its children are matched.`,
    },
    VUE_ROUTER_B0038: {
      why: (p: { path: string }) =>
        `The route "${p.path}" has a \`props\` that is not \`true\` or \`false\`. It is ignored.`,
      fix: 'Use a `props` function or object in definePage(), or set `props` to `true` or `false`.',
    },

    // --- codegen/generateReplacedFilesWarnings.ts ---
    VUE_ROUTER_B0032: {
      why: (p: { fullPath: string; replaced: string }) =>
        `Conflicting files found for route "${p.fullPath}". Another file replaces ${p.replaced} in the same route, so it is never used.`,
      fix: (p: { replaced: string; hint?: string }) =>
        [`Remove ${p.replaced}.`, p.hint].filter(Boolean).join(' '),
      docs: 'https://router.vuejs.org/errors/vue_router_b0032',
    },
    VUE_ROUTER_B0036: {
      why: (p: { files: string; path: string }) =>
        `Files ${p.files} create pages at the same URL "${p.path}", so only one of them is matched.`,
      fix: 'Rename or move one of the files, or give one of them a different path with definePage().',
    },
    VUE_ROUTER_B0033: {
      why: (p: { file: string }) =>
        `The explicit "@default" view suffix in "${p.file}" is deprecated because the default view is already implied by the file name.`,
      fix: 'Remove the "@default" suffix from the file name.',
      docs: 'https://router.vuejs.org/errors/vue_router_b0033',
    },

    // --- index.ts ---
    VUE_ROUTER_B0030: {
      why: '`caseSensitive` will default to `true` in the next major.',
      fix: 'Set `caseSensitive` to silence this warning.',
    },

    // --- core/treeNodeValue.ts ---
    VUE_ROUTER_B0042: {
      why: (p: { paramName: string; segment: string }) =>
        `The query param "${p.paramName}" in "${p.segment}" has a list of query parsers. Only \`$parsers\` takes a list. It is ignored.`,
      fix: 'Move the query parsers to `$parsers`, or give the param a parser name or an options object.',
    },
    VUE_ROUTER_B0022: {
      why: (p: {
        segment: string
        usedParamName: string
        ignoredParamNames: string
      }) =>
        `Only one hash param can be declared per route. In "${p.segment}", using "${p.usedParamName}" and ignoring: ${p.ignoredParamNames}.`,
      fix: (p: { usedParamName: string; ignoredParamNames: string }) =>
        `Keep only one from ${p.ignoredParamNames} and ${p.usedParamName} or merge them into one single property.`,
    },
  },
})
