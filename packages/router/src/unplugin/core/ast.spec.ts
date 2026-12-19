import { describe, expect, it } from 'vitest'
import {
  extractStaticImports,
  extractStaticImportsFromCode,
  getLang,
  isCallOf,
  parseCode,
} from './ast'

describe('ast helpers', () => {
  describe('getLang', () => {
    it('extracts extension without leading dot or query string', () => {
      expect(getLang('src/pages/index.vue')).toBe('vue')
      expect(getLang('src/pages/index.vue?definePage&vue')).toBe('vue')
      expect(getLang('src/pages/index.tsx')).toBe('tsx')
      expect(getLang('src/params/date.mts')).toBe('mts')
      expect(getLang('README')).toBe('')
    })
  })

  describe('parseCode', () => {
    it('parses TypeScript, TSX, JSX, and import attributes', () => {
      expect(
        parseCode(`const x = 'a' as const; const y = x satisfies string`, 'ts')
          .body
      ).toHaveLength(2)
      expect(
        parseCode(`export const el = <div className="a" />`, 'tsx').body
      ).toHaveLength(1)
      expect(parseCode(`export const el = <div />`, 'jsx').body).toHaveLength(1)
      expect(
        parseCode(`import data from './data.json' with { type: 'json' }`, 'ts')
          .body
      ).toHaveLength(1)
      expect(
        parseCode(
          `import data from './data.json' assert { type: 'json' }`,
          'js'
        ).body
      ).toHaveLength(1)
    })
  })

  describe('isCallOf', () => {
    it('matches CallExpression with matching Identifier callee', () => {
      const ast = parseCode(`definePage({}); other()`, 'js')
      const first = ast.body[0]!
      const second = ast.body[1]!
      expect(
        first.type === 'ExpressionStatement' &&
          isCallOf(first.expression, 'definePage')
      ).toBe(true)
      expect(
        second.type === 'ExpressionStatement' &&
          isCallOf(second.expression, 'definePage')
      ).toBe(false)
      expect(isCallOf(null, 'definePage')).toBe(false)
    })
  })

  describe('extractStaticImports', () => {
    it('extracts default, named, aliased, namespace, and string-literal imports', () => {
      const ast = parseCode(
        `
        import def from './a'
        import { foo, bar as baz } from './b'
        import def2, { x, type Ignored } from './c'
        import * as ns from './d'
        import { "kebab-name" as kebab } from './e'
        import type { TypeOnly } from './f'
        import './side-effect'
      `,
        'ts'
      )

      expect(extractStaticImports(ast)).toEqual([
        {
          specifier: './a',
          defaultImport: 'def',
          namespacedImport: undefined,
          namedImports: [],
        },
        {
          specifier: './b',
          defaultImport: undefined,
          namespacedImport: undefined,
          namedImports: [
            { imported: 'foo', local: 'foo' },
            { imported: 'bar', local: 'baz' },
          ],
        },
        {
          specifier: './c',
          defaultImport: 'def2',
          namespacedImport: undefined,
          namedImports: [{ imported: 'x', local: 'x' }],
        },
        {
          specifier: './d',
          defaultImport: undefined,
          namespacedImport: 'ns',
          namedImports: [],
        },
        {
          specifier: './e',
          defaultImport: undefined,
          namespacedImport: undefined,
          namedImports: [
            { imported: 'kebab-name', local: 'kebab', isStringLiteral: true },
          ],
        },
        {
          specifier: './side-effect',
          defaultImport: undefined,
          namespacedImport: undefined,
          namedImports: [],
        },
      ])
    })

    it('ignores commented imports and returns empty array on parse errors', () => {
      expect(
        extractStaticImportsFromCode(
          `// import fake from './fake'\nconst s = "import fake2 from './fake2'"`,
          'ts'
        )
      ).toEqual([])
      expect(extractStaticImportsFromCode(`const x = 1`, 'ts')).toEqual([])
      expect(extractStaticImportsFromCode(`import { from`, 'ts')).toEqual([])
    })
  })
})
