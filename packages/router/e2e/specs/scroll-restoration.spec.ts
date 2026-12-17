import { expect, test, type Locator, type Page } from '@playwright/test'
import { reloadKeepingState } from './utils'

async function click(link: Locator) {
  await link.evaluate(element => (element as HTMLElement).click())
}

const link = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true })

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

// A killed page never fires pagehide, so later writes must be lost too
async function hideThenFreezeStorage(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
    delete (document as { visibilityState?: unknown }).visibilityState
    const storage = sessionStorage
    const frozen = new Proxy(storage, {
      get: (target, key) => {
        if (key === 'setItem' || key === 'removeItem' || key === 'clear') {
          return () => {}
        }
        const value = Reflect.get(target, key)
        return typeof value === 'function' ? value.bind(target) : value
      },
      set: () => true,
      deleteProperty: () => true,
    })
    Object.defineProperty(window, 'sessionStorage', { get: () => frozen })
  })
}

for (const history of ['web', 'navigation'] as const) {
  test.describe(`scroll-restoration (${history} history)`, () => {
    test.beforeEach(({ page }) =>
      page.addInitScript(history => (window.__history = history), history)
    )

    test('restores only after the destination component mounts', async ({
      page,
    }) => {
      await page.goto('/scroll-restoration/automatic-a')
      await expect(page.locator('.automatic-a')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 600))

      await click(link(page, 'neutral'))
      await expect(page.locator('.neutral')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 0))

      await click(link(page, 'automatic-b'))
      await expect(page.locator('.neutral.fade-leave-active')).toBeVisible()
      expect(await scrollY(page)).toBe(0)

      await expect(page.locator('.automatic-b')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(600)
    })

    // https://github.com/nuxt/nuxt/issues/36660
    test.describe('same page hash links', () => {
      const targetTop = (page: Page) =>
        page.evaluate(
          () => document.getElementById('target')!.getBoundingClientRect().top
        )

      test.beforeEach(async ({ page }) => {
        await page.goto('/scroll-restoration/anchors')
        await expect(page.locator('.anchors')).toBeVisible()
        await page.evaluate(() => window.scrollTo(0, 300))
      })

      test('restores the position on back after a native link', async ({
        page,
      }) => {
        await click(page.locator('#native-anchor'))
        await expect(page).toHaveURL(/\/anchors#target$/)
        await expect.poll(() => targetTop(page)).toBeLessThan(1)

        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors$/)
        await expect.poll(() => scrollY(page)).toBe(300)
      })

      test('restores the position on forward after a native link', async ({
        page,
      }) => {
        await click(page.locator('#native-anchor'))
        await expect(page).toHaveURL(/\/anchors#target$/)
        await expect.poll(() => targetTop(page)).toBeLessThan(1)
        await page.evaluate(() => window.scrollTo(0, 2500))

        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors$/)
        await page.evaluate(() => window.history.forward())
        await expect(page).toHaveURL(/\/anchors#target$/)
        await expect.poll(() => scrollY(page)).toBe(2500)
      })

      test('restores the position on back after a router-link', async ({
        page,
      }) => {
        await click(page.locator('#router-link-anchor'))
        await expect(page).toHaveURL(/\/anchors#target$/)
        await expect.poll(() => targetTop(page)).toBeLessThan(1)

        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors$/)
        await expect.poll(() => scrollY(page)).toBe(300)
      })

      test('restores the position on back after a slow native link', async ({
        page,
      }) => {
        await page.goto('/scroll-restoration/anchors?slow')
        await expect(page.locator('.anchors')).toBeVisible()
        await page.evaluate(() => window.scrollTo(0, 300))

        await click(page.locator('#native-anchor'))
        await expect(page).toHaveURL(/\/anchors\?slow#target$/)
        await expect.poll(() => targetTop(page)).toBeLessThan(1)
        await page.waitForTimeout(300)

        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors\?slow$/)
        await expect.poll(() => scrollY(page)).toBe(300)
      })

      test('scrolls to a visited hash after a native link', async ({
        page,
      }) => {
        await click(page.locator('#native-anchor'))
        await expect.poll(() => targetTop(page)).toBeLessThan(1)
        await page.evaluate(() => window.scrollTo(0, 2500))
        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors$/)
        await expect.poll(() => scrollY(page)).toBe(300)

        await click(page.locator('#native-anchor'))
        await expect(page).toHaveURL(/#target$/)
        await expect
          .poll(async () => Math.abs(await targetTop(page)))
          .toBeLessThan(1)
      })

      test('restores a position set in the same task as a router-link click', async ({
        page,
      }) => {
        await page.evaluate(() => {
          window.scrollTo(0, 500)
          document.getElementById('router-link-anchor')!.click()
        })
        await expect(page).toHaveURL(/\/anchors#target$/)
        await expect.poll(() => targetTop(page)).toBeLessThan(1)

        await page.evaluate(() => window.history.back())
        await expect(page).toHaveURL(/\/anchors$/)
        await expect.poll(() => scrollY(page)).toBe(500)
      })

      test('ignores state updates after a native link', async ({ page }) => {
        test.skip(history === 'web', 'needs the Navigation API')
        await click(page.locator('#native-anchor'))
        await expect
          .poll(() => page.evaluate(() => window.vm.$route.hash))
          .toBe('#target')
        await page.evaluate(() => navigation.updateCurrentEntry({ state: {} }))
        await page.evaluate(() => window.scrollTo(0, 1234))

        await page.evaluate(() => window.vm.$router.push('/other'))
        await expect(page.locator('.other')).toBeVisible()
        await page.evaluate(() => window.history.back())
        await expect(page.locator('.anchors')).toBeVisible()
        await expect.poll(() => scrollY(page)).toBe(1234)
      })

      test('scrolls again to the current hash with a router-link', async ({
        page,
      }) => {
        await page.goto('/scroll-restoration/anchors#target')
        await expect(page.locator('.anchors')).toBeVisible()
        await page.evaluate(() => window.scrollTo(0, 500))

        await click(page.locator('#router-link-anchor'))
        await expect.poll(() => targetTop(page)).toBeLessThan(1)
      })
    })

    test.describe('scroll-margin-top', () => {
      const marginTargetTop = (page: Page) =>
        page.evaluate(() =>
          Math.round(
            document.getElementById('margin-target')!.getBoundingClientRect()
              .top
          )
        )

      test('is used by a router-link to a hash', async ({ page }) => {
        await page.goto('/scroll-restoration/anchors')
        await expect(page.locator('.anchors')).toBeVisible()

        await click(page.locator('#margin-link'))
        await expect.poll(() => marginTargetTop(page)).toBe(40)
      })

      test('is used when a page opens with a hash', async ({ page }) => {
        await page.goto('/scroll-restoration/neutral')
        await expect(page.locator('.neutral')).toBeVisible()
        await page.evaluate(() =>
          window.vm.$router.push('/anchors#margin-target')
        )

        await expect(page.locator('.anchors')).toBeVisible()
        await expect.poll(() => marginTargetTop(page)).toBe(40)
      })
    })

    test.describe('smooth scroll-behavior', () => {
      // positions seen by scroll events since the last call
      const scrolledPositions = (page: Page) =>
        page.evaluate(() => window.__scrolled!.splice(0))

      test.beforeEach(async ({ page }) => {
        await page.goto('/scroll-restoration/other')
        await expect(page.locator('.other')).toBeVisible()
        await page.evaluate(() => {
          document.documentElement.style.scrollBehavior = 'smooth'
          window.__scrolled = []
          window.addEventListener('scroll', () =>
            window.__scrolled!.push(window.scrollY)
          )
          window.scrollTo({ top: 1000, behavior: 'instant' })
        })
        // the scroll event is async
        await expect.poll(() => scrolledPositions(page)).toEqual([1000])
      })

      test('does not animate a new page or a restore', async ({ page }) => {
        await click(link(page, 'anchors'))
        await expect(page.locator('.anchors')).toBeVisible()
        await expect.poll(() => scrollY(page)).toBe(0)
        await expect.poll(() => scrolledPositions(page)).toEqual([0])

        await page.evaluate(() => window.history.back())
        await expect(page.locator('.other')).toBeVisible()
        await expect.poll(() => scrollY(page)).toBe(1000)
        await expect.poll(() => scrolledPositions(page)).toEqual([1000])
      })

      test('animates a hash link', async ({ page }) => {
        await click(link(page, 'anchors'))
        await expect(page.locator('.anchors')).toBeVisible()
        await expect.poll(() => scrollY(page)).toBe(0)
        await scrolledPositions(page)

        await click(page.locator('#margin-link'))
        await expect
          .poll(() =>
            page.evaluate(() =>
              Math.round(
                document
                  .getElementById('margin-target')!
                  .getBoundingClientRect().top
              )
            )
          )
          .toBe(40)
        expect((await scrolledPositions(page)).length).toBeGreaterThan(1)
      })
    })

    test('keeps the position on a query only push with a path key', async ({
      page,
    }) => {
      await page.goto('/scroll-restoration/search')
      await expect(page.locator('.search')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 1500))

      await click(page.locator('#query-link'))
      await expect(page).toHaveURL(/\/search\?page=2$/)
      await page.waitForTimeout(100)
      expect(await scrollY(page)).toBe(1500)
    })

    test('ignores scrolling of the leaving page during a transition', async ({
      page,
    }) => {
      await page.goto('/scroll-restoration/other')
      await expect(page.locator('.other')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 1000))
      await click(link(page, 'anchors'))
      await expect(page.locator('.anchors')).toBeVisible()
      await expect(page.locator('.fade-enter-active')).toHaveCount(0)
      await page.evaluate(() => window.scrollTo(0, 300))

      await page.evaluate(() => window.history.back())
      await expect(page.locator('.anchors.fade-leave-active')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 700))

      await expect(page.locator('.other')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(1000)
    })

    test('does not reuse a native fragment scroll for a later navigation', async ({
      page,
    }) => {
      await page.goto('/scroll-restoration/other')
      await expect(page.locator('.other')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 1000))

      // leave /other so its position is saved
      await page.evaluate(() => window.vm.$router.push('/anchors'))
      await expect(page.locator('.anchors')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 300))

      // hold the native hash navigation until the page is traversed
      await page.evaluate(() => {
        window.vm.$router.beforeEach(to =>
          to.hash === '#target' ? new Promise(() => {}) : true
        )
      })
      await click(page.locator('#native-anchor'))
      await expect(page).toHaveURL(/\/anchors#target$/)

      // finish a traversal before the held navigation can capture
      await page.evaluate(() => window.history.go(-2))
      await expect(page.locator('.other')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(1000)
    })

    test('keeps one position per history entry', async ({ page }) => {
      await page.goto('/scroll-restoration/other')
      await expect(page.locator('.other')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 400))
      await click(link(page, 'neutral'))
      await expect(page.locator('.neutral')).toBeVisible()

      // a link makes a new entry
      await click(link(page, 'other'))
      await expect(page.locator('.other')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(0)
      await page.evaluate(() => window.scrollTo(0, 900))

      await page.evaluate(() => window.history.go(-2))
      await expect.poll(() => scrollY(page)).toBe(400)
    })

    test('starts at the top when the URL is opened again', async ({ page }) => {
      await page.goto('/scroll-restoration/other')
      await expect(page.locator('.other')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 1000))

      await page.goto('/')
      await page.goto('/scroll-restoration/other')

      await expect(page.locator('.other')).toBeVisible()
      await page.waitForTimeout(100)
      expect(await scrollY(page)).toBe(0)
    })

    test('captures when hidden and restores after reload', async ({ page }) => {
      await page.goto('/scroll-restoration/automatic-a')
      await expect(page.locator('.automatic-a')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 720))

      await reloadKeepingState(page)

      await expect(page.locator('.automatic-a')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(720)
    })

    test('restores after leaving to another document and going back', async ({
      page,
    }) => {
      await page.goto('/scroll-restoration/automatic-a')
      await expect(page.locator('.automatic-a')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 640))

      await page.goto('/')
      await page.goBack()

      await expect(page.locator('.automatic-a')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(640)
    })

    test('restores after the hidden page is killed', async ({ page }) => {
      await page.goto('/scroll-restoration/automatic-a')
      await expect(page.locator('.automatic-a')).toBeVisible()
      await page.evaluate(() => window.scrollTo(0, 480))

      await hideThenFreezeStorage(page)
      await page.evaluate(() => window.scrollTo(0, 900))
      await reloadKeepingState(page)

      await expect(page.locator('.automatic-a')).toBeVisible()
      await expect.poll(() => scrollY(page)).toBe(480)
    })
  })
}
