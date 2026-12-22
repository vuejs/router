import type { TransformResult } from 'vite'
import { expect, describe, it } from 'vitest'
import {
  definePageTransform,
  extractDefinePageInfo,
  transformPageComponent,
} from './definePage'
import { ts } from '../utils'
import { TreeNodeValueStatic, isTreeParamOptional } from './treeNodeValue'
import { mockWarn } from '../../tests/vitest-mock-warn'
import { compileScript, parse } from '@vue/compiler-sfc'

const vue = String.raw

const sampleCode = vue`
<script setup>
const a = 1
definePage({
  name: 'custom',
  path: '/custom',
})
const b = 1
</script>

<template>
  <div>hello</div>
</template>
      `

describe('definePage', () => {
  mockWarn()
  it('removes definePage', () => {
    const result = transformPageComponent(sampleCode, 'src/pages/basic.vue')

    expect(result?.code).toMatchSnapshot()
  })

  describe('sourcemap option', () => {
    it('generates a sourcemap by default', () => {
      const result = transformPageComponent(sampleCode, 'src/pages/basic.vue')

      expect(result?.map).toBeTruthy()
    })

    it('skips the sourcemap when sourcemap is false', () => {
      const result = transformPageComponent(sampleCode, 'src/pages/basic.vue', {
        sourcemap: false,
      })

      expect(result?.code).toBeTruthy()
      expect(result?.map).toBeNull()
    })

    it('skips the sourcemap when extracting definePage', async () => {
      const result = (await definePageTransform({
        code: sampleCode,
        id: 'src/pages/basic.vue?definePage',
        sourcemap: false,
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain('export default')
      expect(result.map).toBeNull()
    })
  })

  describe('imports', () => {
    it('keeps used named imports', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import { my_var, not_used, my_func, my_num } from './lib'
definePage({
  meta: {
    [my_var]: 'hello',
    other: my_func,
    custom() {
      return my_num
    }
  }
})
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(result).toHaveProperty('code')
      expect(result?.code).toMatchSnapshot()
    })

    it('keeps used aliased named imports', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import { my_var, my_func as fn, not_used } from './lib'
definePage({
  meta: {
    [my_var]: 'hello',
    other: fn,
  }
})
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(result.code).toMatchInlineSnapshot(`
        "import {my_var, my_func as fn} from './lib'
        export default {
          meta: {
            [my_var]: 'hello',
            other: fn,
          }
        }"
      `)
    })

    it('keeps used default imports', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import my_var from './lib'
definePage({
  meta: {
    [my_var]: 'hello',
  }
  })
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(result).toHaveProperty('code')
      expect(result?.code).toMatchSnapshot()
    })

    it('removes default unused imports', async () => {
      const resultDefault = (await definePageTransform({
        code: vue`
<script setup>
import my_var from './lib'
definePage({name: 'ok'})
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(resultDefault).toHaveProperty('code')
      expect(resultDefault?.code).toMatchSnapshot()
    })

    it('removes unused star imports', async () => {
      const resultStar = (await definePageTransform({
        code: vue`
<script setup>
import * as lib from './my-lib'
definePage({name: 'ok'})
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(resultStar).toHaveProperty('code')
      expect(resultStar?.code).toMatchSnapshot()
    })

    it('works with star imports', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import * as lib from './my-lib'
definePage({
  meta: {
    [lib.my_var]: 'hello',
  }
  })
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(result).toHaveProperty('code')
      expect(result?.code).toMatchSnapshot()
    })

    it('works when combining named and default imports', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import my_var, { not_used, my_func, not_used_either } from './lib'
definePage({
  meta: {
    [my_var]: 'hello',
    other: my_func,
  }
})
</script>
`,
        id: 'src/pages/with-imports.vue&definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>
      expect(result).toHaveProperty('code')
      expect(result?.code).toMatchSnapshot()
    })

    it('keeps imports from normal <script> when definePage is in <script setup>', async () => {
      const result = (await definePageTransform({
        code: vue`
<script lang="ts">
import { fromScript } from './script-lib'
</script>
<script setup lang="ts">
import { fromSetup } from './setup-lib'
import type { OnlyType } from './types'
definePage({
  meta: {
    a: fromScript,
    b: fromSetup,
  },
  beforeEnter(fromSetup: OnlyType) {
    return !!fromSetup
  },
})
</script>
`,
        id: 'src/pages/dual-script.vue?definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(`import {fromScript} from './script-lib'`)
      expect(result.code).toContain(`import {fromSetup} from './setup-lib'`)
      expect(result.code).not.toContain('./types')
    })

    it('omits imported identifiers that are only shadowed by local parameters', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup lang="ts">
import { to, realGuard } from './guards'
definePage({
  beforeEnter(to) {
    return realGuard(to)
  },
})
</script>
`,
        id: 'src/pages/shadowed.vue?definePage&vue&lang.ts',
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(`import {realGuard} from './guards'`)
      expect(result.code).not.toContain('import {to')
    })

    it.each([
      [
        'after extracted properties with type annotations',
        `{
  params: { query: { tags: { default: (): string[] => [] as string[] } } },
  beforeEnter: used,
}`,
      ],
      [
        'in constructor parameter properties',
        `{ beforeEnter() { class A { constructor(public a = used()) {} } return !!new A().a } }`,
      ],
      [
        'in enum initializers',
        `{ beforeEnter() { enum E { A = used() } return !!E.A } }`,
      ],
      ['as a JSX tag', `{ meta: { icon: () => <used /> } }`],
      ['as a JSX namespace', `{ meta: { icon: () => <used.Icon /> } }`],
    ])('keeps imports used %s', async (_, record) => {
      const result = (await definePageTransform({
        code: `<script setup lang="tsx">
import { used, unused } from './lib'
definePage(${record})
</script>`,
        id: 'src/pages/used-import.vue?definePage&vue&lang.tsx',
        sourcemap: false,
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(`import {used} from './lib'`)
    })

    it('omits imports only used in extracted properties, attributes and member names', async () => {
      const result = (await definePageTransform({
        code: `<script setup lang="tsx">
import Used, { parse, title, Icon } from './lib'
definePage({
  params: { query: { tags: { default: () => parse(<Icon />) } } },
  meta: { icon: () => <Used.Icon title="a" /> },
})
</script>`,
        id: 'src/pages/unused-import.vue?definePage&vue&lang.tsx',
        sourcemap: false,
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(`import Used from './lib'`)
    })

    it('keeps both bindings of a default plus namespace import', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import defaults, * as config from './config'
definePage({ meta: { defaults, value: config.value } })
</script>
`,
        id: 'src/pages/default-namespace.vue?definePage&vue&lang.ts',
        sourcemap: false,
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(
        `import defaults, * as config from './config'`
      )
    })

    it('escapes quotes in preserved import specifiers', async () => {
      const result = (await definePageTransform({
        code: `<script setup>
import * as ns from "./it's"
import { x } from "./a'b"
definePage({ meta: { a: ns.value, x } })
</script>`,
        id: 'src/pages/quoted-specifier.vue?definePage&vue&lang.ts',
        sourcemap: false,
      })) as Exclude<TransformResult, string>

      expect(result.code).toContain(`import * as ns from './it\\'s'`)
      expect(result.code).toContain(`import {x} from './a\\'b'`)
    })
  })

  it('works with jsx', async () => {
    const code = ts`
    const a = 1
    definePage({
      name: 'custom',
      redirect: '/',
    })
    const b = 1
    `,
      result = (await definePageTransform({
        code,
        id: 'src/pages/basic.jsx?definePage&lang.jsx',
      })) as Exclude<TransformResult, string>
    expect(result).toBeDefined()
    expect(result).toHaveProperty('code')
    expect(result?.code).toMatchSnapshot()
  })

  describe('properties extracted at build time', () => {
    async function extract(definePageCode: string) {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import { a, b } from './lib'
${definePageCode}
</script>
`,
        id: 'src/pages/basic.vue?definePage&vue',
      })) as Exclude<TransformResult, string>
      return result.code
    }

    it('removes name, path, alias, params and static meta', async () => {
      expect(
        await extract(`definePage({
  name: 'custom',
  redirect: '/',
  path: '/custom',
  'alias': ['/other'],
  meta: { a: 1 },
  params: { query: { page: 'int' } },
})`)
      ).toMatchInlineSnapshot(`
        "export default {
          redirect: '/',
          }"
      `)
    })

    it('removes a literal props but keeps a props function', async () => {
      expect(
        await extract(`definePage({ props: true, redirect: '/' })`)
      ).toMatchInlineSnapshot(`"export default { redirect: '/' }"`)
      expect(
        await extract(`definePage({ props: to => to.params })`)
      ).toMatchInlineSnapshot(`"export default { props: to => to.params }"`)
    })

    it('removes invalid name and path and their unused imports', async () => {
      expect(
        await extract(`definePage({ name: a, path: b, redirect: '/' })`)
      ).toMatchInlineSnapshot(`"export default { redirect: '/' }"`)
    })

    it('removes the meta entries with static values', async () => {
      expect(
        await extract(`definePage({
  meta: {
    stacks: [{ path: 'a', n: -1 }],
    'title': \`Home\`,
    fn: a,
    nested: { b },
    [b]: null,
    ok: null,
  },
})`)
      ).toMatchInlineSnapshot(`
        "import {a, b} from './lib'
        export default {
          meta: {
            fn: a,
            nested: { b },
            [b]: null,
            },
        }"
      `)
      expect(
        await extract(`definePage({ meta: { a: 1, list: ['a'] } })`)
      ).toMatchInlineSnapshot(`"export default { }"`)
    })

    it('keeps the whole meta with a spread', async () => {
      expect(await extract(`definePage({ meta: { a: 1, ...b } })`))
        .toMatchInlineSnapshot(`
        "import {b} from './lib'
        export default { meta: { a: 1, ...b } }"
      `)
    })

    it('keeps imports used by other properties', async () => {
      expect(await extract(`definePage({ alias: [a], meta: { b } })`))
        .toMatchInlineSnapshot(`
        "import {b} from './lib'
        export default { meta: { b } }"
      `)
    })

    it('removes spreads and non-literal computed keys', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
import { defaults, b } from './lib'
definePage({ ...defaults, [key]: { old: true }, redirect: '/', kept: b })
</script>
`,
        id: 'src/pages/basic.vue?definePage&vue',
      })) as Exclude<TransformResult, string>

      expect(result.code).toMatchInlineSnapshot(`
        "import {b} from './lib'
        export default { redirect: '/', kept: b }"
      `)
    })
  })

  it('handles definePage using a variable from setup gracefully', async () => {
    const code = `
<script setup>
const a = 1
definePage({
  name: a,
})
</script>
`
    const result = await definePageTransform({
      code,
      id: 'src/pages/basic.vue&definePage&vue',
    })

    // Should return empty object instead of throwing
    expect(result).toBe('export default {}')
    expect(
      '`definePage()` in <script setup> cannot reference locally declared variables'
    ).toHaveBeenWarned()
  })

  it('rejects function-scoped var declarations inside control flow but allows vars inside nested functions', async () => {
    for (const stmt of [
      'for (var i = 0; i < 1; i++) {}',
      'if (true) { var i = 1 }',
    ]) {
      const result = await definePageTransform({
        code: `<script setup>\n${stmt}\ndefinePage({ meta: { value: i } })\n</script>`,
        id: 'src/pages/var-scope.vue?definePage&vue',
        sourcemap: false,
      })
      expect(result).toBe('export default {}')
      expect(
        '`definePage()` in <script setup> cannot reference locally declared variables (i)'
      ).toHaveBeenWarned()
    }

    const ok = (await definePageTransform({
      code: `<script setup>
import { value } from './lib'
if (true) {
  const fn = () => {
    var value = 1
    return value
  }
  fn()
}
definePage({
  meta: { value },
  beforeEnter() {
    var local = 1
    return !!local
  },
})
</script>`,
      id: 'src/pages/var-nested.vue?definePage&vue',
      sourcemap: false,
    })) as Exclude<TransformResult, string>

    expect(ok.code).toContain(`import {value} from './lib'`)
    expect(ok.code).toContain('beforeEnter()')
  })

  it('rejects references to local TypeScript namespaces in definePage', async () => {
    const result = await definePageTransform({
      code: `<script setup lang="ts">
namespace Cfg {
  export const value = 1
}
definePage({ meta: { value: Cfg.value } })
</script>`,
      id: 'src/pages/namespace-scope.vue?definePage&vue&lang.ts',
      sourcemap: false,
    })

    expect(result).toBe('export default {}')
    expect(
      '`definePage()` in <script setup> cannot reference locally declared variables (Cfg)'
    ).toHaveBeenWarned()
  })

  it('rejects references to default-exported named functions and classes', async () => {
    for (const decl of [
      'export default function Page() { return null }',
      'export default class Page {}',
    ]) {
      const result = await definePageTransform({
        code: `<script lang="ts">\n${decl}\ndefinePage({ beforeEnter: () => !!Page })\n</script>`,
        id: 'src/pages/default-export.vue?definePage&vue&lang.ts',
        sourcemap: false,
      })
      expect(result).toBe('export default {}')
      expect(
        'cannot reference locally declared variables (Page)'
      ).toHaveBeenWarned()
    }
  })

  describe('routeProps option', () => {
    function transformScript(script: string, lang = 'ts') {
      return transformPageComponent(
        `<script setup lang="${lang}">\n${script}\n</script>\n`,
        'src/pages/users/[userId].vue',
        { routeProps: ['userId', 'page'] }
      )?.code
    }

    /** Runtime props declared by Vue for the transformed SFC */
    function compileProps(script: string, lang = 'ts') {
      const code = transformScript(script, lang)
      const { descriptor } = parse(code!, { filename: 'page.vue' })
      const { content } = compileScript(descriptor, { id: 'page' })
      return content.slice(
        content.indexOf('props: '),
        content.indexOf('setup(')
      )
    }

    it('declares the params in `defineProps()`', () => {
      expect(
        transformScript(`const props = defineProps()
definePage({ props: true })`)
      ).toContain(`const props = defineProps(["userId","page"])`)
    })

    it('declares the params without `definePage()`', () => {
      expect(transformScript(`defineProps()`)).toContain(
        `defineProps(["userId","page"])`
      )
    })

    it('adds the params to the type argument of `defineProps()`', () => {
      expect(
        transformScript(
          `const props = withDefaults(defineProps<Props & { extra?: string }>(), {})`
        )
      ).toContain(
        `const props = withDefaults(defineProps<{ "userId"?: any; "page"?: any } & (Props & { extra?: string })>(), {})`
      )
    })

    it('makes Vue declare the params at runtime', () => {
      const props = compileProps(`defineProps()`)
      expect(props).toContain('"userId"')
      expect(props).toContain('"page"')
    })

    it('keeps the runtime types of props declared by the user', () => {
      const props = compileProps(
        `defineProps<{ page: number; extra: boolean }>()`
      )
      expect(props).toMatch(/"?userId"?: \{ type: null/)
      expect(props).toMatch(/"?page"?: \{ type: Number/)
      expect(props).toMatch(/"?extra"?: \{ type: Boolean, required: true/)
    })

    it('works in a js script', () => {
      expect(compileProps(`defineProps()`, 'js')).toContain('"userId"')
    })

    it('leaves runtime props declarations untouched', () => {
      expect(transformScript(`defineProps(['other'])`)).toBeUndefined()
    })
  })

  describe('duplicate definePage()', () => {
    const duplicateCode = vue`
<script setup>
definePage({
  name: 'first',
})
definePage({
  name: 'second',
})
</script>
`

    it('does not throw and keeps the first call when extracting', async () => {
      const result = (await definePageTransform({
        code: vue`
<script setup>
definePage({ redirect: '/first' })
definePage({ redirect: '/second' })
</script>
`,
        id: 'src/pages/dup.vue?definePage&vue',
      })) as Exclude<TransformResult, string>

      expect(result).toHaveProperty('code')
      expect(result?.code).toContain('first')
      expect(result?.code).not.toContain('second')
      expect('duplicate definePage() call').toHaveBeenWarned()
    })

    it('removes every call from the component and does not throw', async () => {
      const result = (await definePageTransform({
        code: duplicateCode,
        id: 'src/pages/dup.vue',
      })) as Exclude<TransformResult, string>

      expect(result).toHaveProperty('code')
      expect(result?.code).not.toContain('definePage')
      expect('duplicate definePage() call').toHaveBeenWarned()
    })

    it('extracts info from the first call only', () => {
      expect(extractDefinePageInfo(duplicateCode, 'src/pages/dup.vue')).toEqual(
        {
          name: 'first',
          hasRemainingProperties: false,
        }
      )
      expect('duplicate definePage() call').toHaveBeenWarned()
    })
  })

  it('extracts name and path', () => {
    expect(extractDefinePageInfo(sampleCode, 'src/pages/basic.vue')).toEqual({
      name: 'custom',
      path: '/custom',
      hasRemainingProperties: false,
    })
  })

  it('extracts name and path wrapped in TypeScript expressions', () => {
    const code = vue`
<script setup lang="ts">
type PageName = 'custom'
definePage({
  name: 'custom' satisfies PageName,
  path: '/custom' as const,
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/basic.vue')).toEqual({
      name: 'custom',
      path: '/custom',
      hasRemainingProperties: false,
    })
  })

  it('extracts aliases wrapped in TypeScript expressions', () => {
    const code = vue`
<script setup lang="ts">
definePage({
  alias: ['/first' as const, '/second'] satisfies string[],
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/basic.vue')).toEqual({
      alias: ['/first', '/second'],
      hasRemainingProperties: false,
    })
  })

  it('extracts a single alias wrapped in a TypeScript expression', () => {
    const code = vue`
<script setup lang="ts">
definePage({
  alias: ('/third' as string),
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/basic.vue')).toEqual({
      alias: ['/third'],
      hasRemainingProperties: false,
    })
  })

  it('extracts name, path, alias, and params with quoted keys', () => {
    const code = vue`
<script setup>
definePage({
  'name': 'custom',
  "path": '/custom',
  'alias': ['/other'],
  'params': { hash: { tab: 'tab' } },
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/basic.vue')).toEqual({
      name: 'custom',
      path: '/custom',
      alias: ['/other'],
      params: { hash: { tab: 'tab' } },
      hasRemainingProperties: false,
    })
  })

  it('extracts params with quoted nested keys', () => {
    const code = vue`
<script setup>
definePage({
  "params": {
    "path": { "id": "int", "slug": { "parser": "slug", "re": null } },
    "query": {
      "page": { "parser": "int", "default": 1, "format": "value" },
      "tab": "tab"
    },
    "hash": { "section": { "parser": "tab", "required": true } }
  }
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/basic.vue')).toEqual({
      params: {
        path: { id: 'int', slug: { parser: 'slug', re: null } },
        query: {
          page: { parser: 'int', default: '1', format: 'value' },
          tab: { parser: 'tab' },
        },
        hash: { section: { parser: 'tab', required: true } },
      },
      hasRemainingProperties: false,
    })
  })

  it('extracts $parsers with TypeScript wrappers', () => {
    const code = `<script setup lang="ts">
definePage({
  params: {
    query: {
      $parsers: ['zod' as const, ('valibot' satisfies string), 'raw'] as const,
    },
  },
})
</script>`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      params: { query: { $parsers: ['zod', 'valibot', 'raw'] } },
      hasRemainingProperties: false,
    })
  })

  it('extracts hash parser names without retaining runtime properties', () => {
    const code = vue`
<script setup>
definePage({
  params: {
    hash: { 'active-tab': 'tab' }
  }
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      hasRemainingProperties: false,
      params: { hash: { 'active-tab': 'tab' } },
    })
  })

  it.each([
    ['1', '1'],
    ['-1.5', '-1.5'],
    ["'overview'", "'overview'"],
    ['false', 'false'],
    ['null', 'null'],
    ['() => 1', '() => 1'],
    ['() => {\n  return 42\n}', '() => {\n  return 42\n}'],
  ])('extracts hash options with default %s', (expression, expected) => {
    const code = `<script setup lang="ts">
definePage({ params: { hash: {
  'active-tab': { parser: 'tab', required: true, default: ${expression} }
} } })
</script>`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      hasRemainingProperties: false,
      params: {
        hash: {
          'active-tab': {
            parser: 'tab',
            required: true,
            default: expected,
          },
        },
      },
    })
  })

  it('extracts path params options with a custom regexp', () => {
    const code = `definePage({ params: { path: {
      org: { re: /@\\w+/ },
      id: { parser: 'int', re: null },
      slug: { parser: null },
      tab: 'tab',
    } } })`
    expect(
      extractDefinePageInfo(code, 'src/pages/test.ts')?.params?.path
    ).toEqual({
      org: { re: '@\\w+' },
      id: { parser: 'int', re: null },
      slug: { parser: null },
      tab: 'tab',
    })
  })

  it('extracts hash options without a parser and ignores format', () => {
    const code = `definePage({ params: { hash: {
      section: { required: false, format: 'array' }
    } } })`
    expect(
      extractDefinePageInfo(code, 'src/pages/test.ts')?.params?.hash
    ).toEqual({
      section: { required: false },
    })
  })

  it.each([
    ["'int'", { parser: 'int' }, true],
    ["{ parser: 'int' }", { parser: 'int' }, true],
    ['{}', { parser: null }, true],
    ['{ required: true }', { parser: null, required: true }, false],
    ['{ required: false }', { parser: null, required: false }, true],
    [
      '{ required: true, default: 0 }',
      { parser: null, required: true, defaultValue: '0' },
      true,
    ],
    [
      "{ parser: 'int', default: () => 1 }",
      { parser: 'int', defaultValue: '() => 1' },
      true,
    ],
  ])('normalizes hash metadata from %s', (expression, expected, optional) => {
    const code = `definePage({ params: { hash: { section: ${expression} } } })`
    const info = extractDefinePageInfo(code, 'src/pages/test.ts')!
    const node = new TreeNodeValueStatic('test', undefined)
    node.setOverride('test.ts', { params: info.params })
    expect(node.hashParams).toEqual([
      { paramName: 'section', ...expected, type: 'hash' },
    ])
    expect(isTreeParamOptional(node.hashParams[0]!)).toBe(optional)
  })

  it('keeps the last of multiple named hash parameters with options', () => {
    const code = `definePage({ params: { hash: {
      section: { required: true }, tab: 'int'
    } } })`
    const node = new TreeNodeValueStatic('test', undefined)
    node.setOverride('test.ts', {
      params: extractDefinePageInfo(code, 'test.ts')!.params,
    })
    expect(node.hashParams).toEqual([
      { paramName: 'tab', parser: 'int', type: 'hash' },
    ])
    expect('using "tab" and ignoring: section').toHaveBeenWarned()
  })

  it('extracts all types of params', () => {
    const codeWithAllParams = vue`
<script setup>
definePage({
  params: {
    path: {
      userId: 'int',
      isActive: 'bool'
    },
    query: {
      page: {
        parser: 'int',
        default: 1,
        format: 'value',
      },
      enabled: 'bool',
      count: {
        parser: 'int',
        default: 42
      },
      active: {
        default: 'none',
      },
    }
  }
})
</script>
`
    expect(
      extractDefinePageInfo(codeWithAllParams, 'src/pages/test.vue')
    ).toEqual({
      hasRemainingProperties: false,
      params: {
        path: {
          userId: 'int',
          isActive: 'bool',
        },
        query: {
          page: {
            parser: 'int',
            default: '1',
            format: 'value',
          },
          enabled: {
            parser: 'bool',
          },
          count: {
            parser: 'int',
            default: '42',
          },
          active: {
            default: "'none'",
          },
        },
      },
    })
  })

  it('extracts arrow function defaults in query params', () => {
    const code = vue`
<script setup lang="ts">
definePage({
  params: {
    query: {
      page: {
        parser: 'int',
        default: () => 1,
      },
      token: {
        parser: 'string',
        default: async () => 123,
      },
      search: {
        default: (value: string) => value,
      },
    }
  }
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      hasRemainingProperties: false,
      params: {
        query: {
          page: {
            parser: 'int',
            default: '() => 1',
          },
          token: {
            parser: 'string',
            default: 'async () => 123',
          },
          search: {
            default: '(value: string) => value',
          },
        },
      },
    })
  })

  it('extracts multiline arrow function defaults in query params', () => {
    const code = vue`
<script setup lang="ts">
definePage({
  params: {
    query: {
      wrapped: {
        default: (value: string) => ({ value }),
      },
      total: {
        default: () => {
          // a comment
          const total = 1 + 2
          return total
        },
      },
    }
  }
})
</script>
`
    // formatting (indentation, semicolons) may differ from the source, so
    // only assert the parts that are stable
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toMatchObject({
      params: {
        query: {
          wrapped: {
            default: expect.stringContaining('(value: string) =>'),
          },
          total: {
            default: expect.stringContaining('// a comment'),
          },
        },
      },
    })

    const paramTotal = extractDefinePageInfo(code, 'src/pages/test.vue')?.params
      ?.query?.total
    // FIXME: should be normalized to the object shape
    expect(
      // @ts-expect-error: multiple possible types
      paramTotal?.default
    ).toBeTypeOf('string')
    const totalDefault: string =
      // @ts-expect-error
      paramTotal?.default
    expect(totalDefault).toContain('() => {')
    expect(totalDefault).toContain('const total = 1 + 2')
    expect(totalDefault).toContain('return total')
  })

  it('extracts arrow function defaults in query params in a ts file', () => {
    const code = ts`
definePage({
  params: {
    query: {
      page: {
        parser: 'int',
        default: () => 1,
      },
      token: {
        default: async () => 123,
      },
      search: {
        default: (value: string) => value,
      },
      total: {
        default: () => {
          // a comment
          const total = 1 + 2
          return total
        },
      },
    }
  }
})
`
    expect(extractDefinePageInfo(code, 'src/pages/test.ts')).toMatchObject({
      hasRemainingProperties: false,
      params: {
        query: {
          page: {
            parser: 'int',
            default: '() => 1',
          },
          token: {
            default: 'async () => 123',
          },
          search: {
            default: '(value: string) => value',
          },
          total: {
            // formatting may differ from the source
            default: expect.stringContaining('// a comment'),
          },
        },
      },
    })
  })

  it('preserves the exact source of multiline arrow function defaults', () => {
    const code = [
      'definePage({',
      '  params: {',
      '    query: {',
      '      total: {',
      '        default: () => {',
      '          // a comment',
      '          const total: number = 1 + 2',
      '          return total',
      '        },',
      '      },',
      '    }',
      '  }',
      '})',
    ].join('\n')

    expect(
      extractDefinePageInfo(code, 'src/pages/test.ts')?.params?.query?.total
    ).toEqual({
      default:
        '() => {\n' +
        '          // a comment\n' +
        '          const total: number = 1 + 2\n' +
        '          return total\n' +
        '        }',
    })
  })

  it('extracts alias as a string', () => {
    const code = vue`
<script setup>
definePage({
  alias: '/other',
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      alias: ['/other'],
      hasRemainingProperties: false,
    })
  })

  it('extracts alias as an array of strings', () => {
    const code = vue`
<script setup>
definePage({
  alias: ['/a', '/b'],
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      alias: ['/a', '/b'],
      hasRemainingProperties: false,
    })
  })

  it('warns on invalid alias (number)', () => {
    const code = vue`
<script setup>
definePage({
  alias: 123,
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      hasRemainingProperties: false,
    })
    expect(
      'route alias must be a string literal or an array of string literals'
    ).toHaveBeenWarned()
  })

  it('warns on invalid alias (variable)', () => {
    const code = vue`
<script setup>
const someVar = '/other'
definePage({
  alias: someVar,
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      hasRemainingProperties: false,
    })
    expect(
      'route alias must be a string literal or an array of string literals'
    ).toHaveBeenWarned()
  })

  it('filters non-string elements from alias array', () => {
    const code = vue`
<script setup>
definePage({
  alias: ['/a', 123, '/b'],
})
</script>
`
    expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
      alias: ['/a', '/b'],
      hasRemainingProperties: false,
    })

    expect(
      `route alias array must only contain string literals.`
    ).toHaveBeenWarned()
  })

  describe('meta', () => {
    function extractMeta(meta: string) {
      return extractDefinePageInfo(
        vue`
<script setup lang="ts">
import { a } from './lib'
definePage({ meta: ${meta} })
</script>
`,
        'src/pages/test.vue'
      )
    }

    it('reads static values', () => {
      expect(
        extractMeta(`{
  stacks: [{ path: 'a', depth: -1 }, \`b\`],
  'title': 'Home',
  n: 0.5,
  ok: true,
  none: null,
  list: ['a'] as const,
}`)
      ).toEqual({
        meta: {
          stacks: [{ path: 'a', depth: -1 }, 'b'],
          title: 'Home',
          n: 0.5,
          ok: true,
          none: null,
          list: ['a'],
        },
        hasRemainingProperties: false,
      })
    })

    it('keeps values that only exist at runtime out of the info', () => {
      expect(
        extractMeta(`{
  title: 'Home',
  fn: a,
  nested: { a },
  list: [a],
  tpl: \`\${a}\`,
  method() {},
  [a]: 1,
}`)
      ).toEqual({
        meta: { title: 'Home' },
        runtimeMetaKeys: ['fn', 'nested', 'list', 'tpl', 'method'],
        hasRemainingProperties: true,
      })
    })

    it('reads nothing from a meta with a spread', () => {
      expect(extractMeta(`{ title: 'Home', ...a }`)).toEqual({
        hasRemainingProperties: true,
      })
    })
  })

  describe('hasRemainingProperties', () => {
    it('is false when only name/path/alias/params are present', () => {
      const code = vue`
<script setup>
definePage({
  name: 'home',
  path: '/home',
  alias: ['/'],
  params: { path: { id: 'int' } },
})
</script>
`
      const result = extractDefinePageInfo(code, 'src/pages/test.vue')
      expect(result?.hasRemainingProperties).toBe(false)
    })

    it('is false when meta only has static values', () => {
      const code = vue`
<script setup>
definePage({
  name: 'home',
  'meta': { requiresAuth: true },
})
</script>
`
      const result = extractDefinePageInfo(code, 'src/pages/test.vue')
      expect(result?.hasRemainingProperties).toBe(false)
    })

    it.each([
      'meta: { requiresAuth }',
      'meta: { ...requiresAuth }',
      'meta: requiresAuth',
      'props(to) { return to.params }',
      'props: to => to.params',
      "props: { id: '1' }",
    ])('is true with %s', property => {
      const code = vue`
<script setup>
definePage({
  ${property},
})
</script>
`
      const result = extractDefinePageInfo(code, 'src/pages/test.vue')
      expect(result?.hasRemainingProperties).toBe(true)
    })

    it('reads literal computed keys', () => {
      const code = vue`
<script setup>
definePage({
  ['name']: 'home',
  ['meta']: { requiresAuth: true },
})
</script>
`
      expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
        name: 'home',
        meta: { requiresAuth: true },
        hasRemainingProperties: false,
      })
    })

    it('warns and ignores dynamic top-level properties', () => {
      const code = vue`
<script setup>
definePage({
  ...defaults,
  [key]: { old: true },
  redirect: '/',
})
</script>
`
      expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
        hasRemainingProperties: true,
      })
      expect('VUE_ROUTER_B0040').toHaveBeenWarnedTimes(2)
    })

    it('is false with a literal props', () => {
      const code = vue`
<script setup>
definePage({ props: true })
</script>
`
      expect(extractDefinePageInfo(code, 'src/pages/test.vue')).toEqual({
        props: true,
        hasRemainingProperties: false,
      })
    })

    it('is false for empty definePage object', () => {
      const code = vue`
<script setup>
definePage({})
</script>
`
      const result = extractDefinePageInfo(code, 'src/pages/test.vue')
      expect(result?.hasRemainingProperties).toBe(false)
    })
  })

  it('extract name skipped when non existent', async () => {
    expect(
      extractDefinePageInfo(
        vue`
<script setup>
const a = 1
const b = 1
</script>

<template>
  <div>hello</div>
</template>
      `,
        'src/pages/basic.vue'
      )
    ).toBeFalsy()
  })

  it('works with comments', async () => {
    const code = vue`
<script setup>
// definePage
</script>

<template>
  <div>hello</div>
</template>
      `
    // no need to transform
    let result = (await definePageTransform({
      code,
      id: 'src/pages/basic.vue',
    })) as Exclude<TransformResult, string>
    expect(result).toBeFalsy()

    // should give an empty object
    result = (await definePageTransform({
      code,
      id: 'src/pages/basic.vue?definePage&vue',
    })) as Exclude<TransformResult, string>

    expect(result).toBe('export default {}')
  })

  it('works if file is named definePage', async () => {
    const result = (await definePageTransform({
      code: sampleCode,
      id: 'src/pages/definePage.vue',
    })) as Exclude<TransformResult, string>

    expect(result).toHaveProperty('code')
    // should be the sfc without the definePage call
    expect(result?.code).toMatchSnapshot()

    expect(
      await definePageTransform({
        code: sampleCode,
        id: 'src/pages/definePage.vue?definePage&vue',
      })
    ).toMatchObject({
      code: ts`
export default {
  }`.trim(),
    })

    expect(
      extractDefinePageInfo(sampleCode, 'src/pages/definePage.vue')
    ).toEqual({
      name: 'custom',
      path: '/custom',
      hasRemainingProperties: false,
    })
  })

  describe('error handling', () => {
    const codeWithSyntaxError = `
<script setup>
definePage({
  name: 'test',,  // syntax error: extra comma
  path: '/test'
})
</script>

<template>
  <div>hello</div>
</template>
      `

    it('handles syntax errors gracefully when extracting definePage', async () => {
      const result = await definePageTransform({
        code: codeWithSyntaxError,
        id: 'src/pages/broken.vue?definePage&vue',
      })

      // Should return empty object instead of crashing
      expect(result).toBe('export default {}')
      expect('Failed to process definePage:').toHaveBeenWarned()
    })

    it('handles syntax errors gracefully when removing definePage from source', async () => {
      const result = await definePageTransform({
        code: codeWithSyntaxError,
        id: 'src/pages/broken.vue',
      })

      // Should return undefined (no transform) instead of crashing
      expect(result).toBeUndefined()
      expect('Failed to process definePage:').toHaveBeenWarned()
    })

    it('handles extractDefinePageNameAndPath with syntax errors gracefully', async () => {
      const result = extractDefinePageInfo(
        codeWithSyntaxError,
        'src/pages/broken.vue'
      )

      // Should return null/undefined instead of crashing
      expect(result).toBeUndefined()
      expect('Failed to extract definePage info:').toHaveBeenWarned()
    })
  })
})
