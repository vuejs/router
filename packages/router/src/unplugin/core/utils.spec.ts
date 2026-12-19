import { describe, expect, it } from 'vitest'
import {
  camelCase,
  getPascalCaseRouteName,
  joinPath,
  pascalCase,
  trimExtension,
} from './utils'
import { createRootTreeNode } from './tree'
import { DEFAULT_OPTIONS, resolveOptions } from '../options'

describe('utils', () => {
  describe('trimExtension', () => {
    it('trims when found', () => {
      expect(trimExtension('foo.vue', ['.vue'])).toBe('foo')
      expect(trimExtension('foo.vue', ['.ts', '.vue'])).toBe('foo')
      expect(trimExtension('foo.ts', ['.ts', '.vue'])).toBe('foo')
      expect(trimExtension('foo.page.vue', ['.page.vue'])).toBe('foo')
    })

    it('skips if not found', () => {
      expect(trimExtension('foo.vue', ['.page.vue'])).toBe('foo.vue')
      expect(trimExtension('foo.page.vue', ['.vue'])).toBe('foo.page')
    })
  })

  describe('joinPath', () => {
    it('joins paths', () => {
      expect(joinPath('/foo', 'bar')).toBe('/foo/bar')
      expect(joinPath('/foo', 'bar', 'baz')).toBe('/foo/bar/baz')
      expect(joinPath('/foo', 'bar', 'baz', 'qux')).toBe('/foo/bar/baz/qux')
      expect(joinPath('/foo', 'bar', 'baz', 'qux', 'quux')).toBe(
        '/foo/bar/baz/qux/quux'
      )
    })

    it('adds a leading slash if missing', () => {
      expect(joinPath('foo')).toBe('/foo')
      expect(joinPath('foo', '')).toBe('/foo')
      expect(joinPath('foo', 'bar')).toBe('/foo/bar')
      expect(joinPath('foo', 'bar', 'baz')).toBe('/foo/bar/baz')
    })

    it('works with empty paths', () => {
      expect(joinPath('', '', '', '')).toBe('/')
      expect(joinPath('', '/', '', '')).toBe('/')
      expect(joinPath('', '/', '', '/')).toBe('/')
      expect(joinPath('', '/', '/', '/')).toBe('/')
      expect(joinPath('/', '', '', '')).toBe('/')
    })

    it('collapses slashes', () => {
      expect(joinPath('/foo/', 'bar')).toBe('/foo/bar')
      expect(joinPath('/foo', 'bar')).toBe('/foo/bar')
      expect(joinPath('/foo', 'bar/', 'foo')).toBe('/foo/bar/foo')
      expect(joinPath('/foo', 'bar', 'foo')).toBe('/foo/bar/foo')
    })

    it('keeps trailing slashes', () => {
      expect(joinPath('/foo', 'bar/')).toBe('/foo/bar/')
      expect(joinPath('/foo/', 'bar/')).toBe('/foo/bar/')
      expect(joinPath('/foo/', 'bar', 'baz/')).toBe('/foo/bar/baz/')
      expect(joinPath('/foo/', 'bar/', 'baz/')).toBe('/foo/bar/baz/')
    })
  })

  describe('getPascalCaseRouteName', () => {
    it('adds Parent with an index child and strips groups', () => {
      const tree = createRootTreeNode(resolveOptions(DEFAULT_OPTIONS))
      const parent = tree.insert('thing', 'thing.vue')
      const index = tree.insert('thing/index', 'thing/index.vue')
      const group = tree.insert('(home)', '(home).vue')

      expect(getPascalCaseRouteName(parent)).toBe('ThingParent')
      expect(getPascalCaseRouteName(index)).toBe('Thing')
      expect(getPascalCaseRouteName(group)).toBe('Root')
    })
  })

  describe('pascalCase / camelCase', () => {
    it('handles separators, camelCase, acronyms, and digits', () => {
      expect(pascalCase('')).toBe('')
      expect(pascalCase('my-date')).toBe('MyDate')
      expect(pascalCase('user_profile.v2/edit')).toBe('UserProfileV2Edit')
      expect(pascalCase('XMLHttpRequest')).toBe('XMLHttpRequest')
      expect(pascalCase('fooBARBaz')).toBe('FooBARBaz')

      expect(camelCase('')).toBe('')
      expect(camelCase('my-date')).toBe('myDate')
      expect(camelCase('user_id')).toBe('userId')
      expect(camelCase('MyDate')).toBe('myDate')
      expect(camelCase('XMLHttpRequest')).toBe('xMLHttpRequest')
      expect(camelCase('FOO')).toBe('fOO')
    })
  })
})
