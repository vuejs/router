import { test, expect, type Page } from '@playwright/test'
import { reloadKeepingState } from './utils'

const BASE = '/navigation-history'

declare global {
  interface Window {
    __alive?: boolean
  }
}

async function open(page: Page, path = '/') {
  await page.goto(BASE + path)
  await page.evaluate(() => window.r.isReady())
  await page.evaluate(() => (window.__alive = true))
}

// a full page load removes the marker
async function expectSamePage(page: Page) {
  expect(await page.evaluate(() => window.__alive)).toBe(true)
}

async function expectRoute(page: Page, fullPath: string) {
  await expect(page.locator('#fullPath')).toHaveText(fullPath)
  await expect(page).toHaveURL(BASE + fullPath)
}

test.describe('createNavigationHistory', () => {
  test('push, replace, and traverse in the same document', async ({ page }) => {
    await open(page)

    await page.evaluate(() => window.r.push('/foo'))
    await expectRoute(page, '/foo')
    await page.evaluate(() => window.r.replace('/bar'))
    await expectRoute(page, '/bar')
    expect(
      await page.evaluate(() => navigation.entries().map(e => e.url))
    ).toHaveLength(2)

    await page.goBack()
    await expectRoute(page, '/')
    await page.goForward()
    await expectRoute(page, '/bar')

    await page.click('#link-foo')
    await expectRoute(page, '/foo')
    await page.evaluate(() => window.r.go(-2))
    await expectRoute(page, '/')
    await expectSamePage(page)
  })

  test('keeps the entry state after a reload', async ({ page }) => {
    const getState = () =>
      page.evaluate(() => navigation.currentEntry!.getState())
    await open(page)
    await page.evaluate(() => window.r.push({ path: '/foo', state: { a: 1 } }))
    await expectRoute(page, '/foo')
    await page.evaluate(() => window.r.push('/bar'))
    await page.goBack()
    await expectRoute(page, '/foo')
    expect(await getState()).toEqual({ a: 1 })
    expect(await page.evaluate(() => history.state)).toBe(null)

    await reloadKeepingState(page)
    await page.evaluate(() => window.r.isReady())
    expect(await getState()).toEqual({ a: 1 })
  })

  test('restores the url when a guard rejects a traversal', async ({
    page,
  }) => {
    await open(page)
    await page.evaluate(() => window.r.push('/foo'))
    await page.evaluate(() => window.r.push('/bar'))
    await expectRoute(page, '/bar')

    await page.evaluate(() => (window.blockedPath = '/'))
    // wait for the guard to reject
    await page.evaluate(
      () =>
        new Promise<void>(resolve => {
          const remove = window.r.afterEach(() => {
            remove()
            resolve()
          })
          window.r.go(-2)
        })
    )
    await expectRoute(page, '/bar')
    expect(await page.evaluate(() => navigation.currentEntry!.index)).toBe(2)

    // the restoring traversal is not seen as a navigation
    await page.evaluate(() => (window.blockedPath = undefined))
    await page.goBack()
    await expectRoute(page, '/foo')
    await expectSamePage(page)
  })

  test('handles fragment navigations', async ({ page }) => {
    await open(page, '/long')
    await page.click('#bottom-link')
    await expectRoute(page, '/long#bottom')
    await page.goBack()
    await expectRoute(page, '/long')
    await expectSamePage(page)
  })

  test('restores the scroll position of each entry', async ({ page }) => {
    const scrollY = () => page.evaluate(() => window.scrollY)
    await open(page, '/long')
    await page.evaluate(() => window.scrollTo(0, 1000))
    await page.evaluate(() => window.r.push('/foo'))
    await page.evaluate(() => window.r.push('/long'))
    await expectRoute(page, '/long')
    await page.evaluate(() => window.scrollTo(0, 500))
    await page.evaluate(() => window.r.push('/foo'))
    await expectRoute(page, '/foo')
    await expect.poll(scrollY).toBe(0)

    await page.goBack()
    await expectRoute(page, '/long')
    await expect.poll(scrollY).toBe(500)
    await page.evaluate(() => window.r.go(-2))
    await expectRoute(page, '/long')
    await expect.poll(scrollY).toBe(1000)
  })
})
