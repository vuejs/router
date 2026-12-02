/**
 * @vitest-environment happy-dom
 */
import { createRouter } from '../../src/router'
import { createMemoryHistory } from '../../src/history/memory'
import type { RouteRecordRaw } from '../../src/types'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { vi, describe, expect, it } from 'vitest'

const Generic = { template: '<div>Generic</div>' }

/**
 * Creates a component with an in-component guard that reports its `this`.
 *
 * @param guardName - guard to add to the component
 * @param template - template of the component
 */
function withGuard(
  guardName: 'beforeRouteLeave' | 'beforeRouteUpdate',
  template = 'text'
) {
  // receives `this.counter`: a reference to `this` in a spy makes Vue warn
  const guardContext = vi.fn()
  const Component = defineComponent({
    template,
    data: () => ({ counter: 0 }),
    [guardName](this: { counter: number }) {
      guardContext(this.counter)
    },
  })
  return { Component, guardContext }
}

async function mountRouter(
  routes: RouteRecordRaw[],
  template = '<router-view />'
) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  mount({ template }, { global: { plugins: [router] } })
  await router.push('/')
  return router
}

describe('beforeRouteLeave', () => {
  it('invokes with the component context', async () => {
    const WithLeave = withGuard('beforeRouteLeave')
    const router = await mountRouter([
      { path: '/', component: Generic },
      { path: '/leave', component: WithLeave.Component },
    ])

    await router.push('/leave')
    await router.push('/')
    expect(WithLeave.guardContext).toHaveBeenCalledExactlyOnceWith(0)
  })

  it('invokes with the component context with named views', async () => {
    const One = withGuard('beforeRouteLeave')
    const Two = withGuard('beforeRouteLeave')
    const router = await mountRouter(
      [
        { path: '/', component: Generic },
        {
          path: '/leave',
          components: { one: One.Component, two: Two.Component },
        },
      ],
      `<router-view name="one" /><router-view name="two" />`
    )

    await router.push('/leave')
    await router.push('/')
    expect(One.guardContext).toHaveBeenCalledExactlyOnceWith(0)
    expect(Two.guardContext).toHaveBeenCalledExactlyOnceWith(0)
  })

  it('invokes with the component context with nested views', async () => {
    const Parent = withGuard('beforeRouteLeave', `<router-view />`)
    const Child = withGuard('beforeRouteLeave')
    const router = await mountRouter([
      { path: '/', component: Generic },
      {
        path: '/leave',
        component: Parent.Component,
        children: [{ path: '', component: Child.Component }],
      },
    ])

    await router.push('/leave')
    await router.push('/')
    expect(Parent.guardContext).toHaveBeenCalledExactlyOnceWith(0)
    expect(Child.guardContext).toHaveBeenCalledExactlyOnceWith(0)
  })

  it('invokes with the component context with nested named views', async () => {
    const Parent = withGuard(
      'beforeRouteLeave',
      `<router-view name="one" /><router-view name="two" />`
    )
    const One = withGuard('beforeRouteLeave')
    const Two = withGuard('beforeRouteLeave')
    const router = await mountRouter([
      { path: '/', component: Generic },
      {
        path: '/leave',
        component: Parent.Component,
        children: [
          {
            path: '',
            components: { one: One.Component, two: Two.Component },
          },
        ],
      },
    ])

    await router.push('/leave')
    await router.push('/')
    expect(Parent.guardContext).toHaveBeenCalledExactlyOnceWith(0)
    expect(One.guardContext).toHaveBeenCalledExactlyOnceWith(0)
    expect(Two.guardContext).toHaveBeenCalledExactlyOnceWith(0)
  })
})

describe('beforeRouteUpdate', () => {
  it('invokes with the component context', async () => {
    const WithParam = withGuard('beforeRouteUpdate')
    const router = await mountRouter([
      { path: '/', component: Generic },
      { path: '/:id', component: WithParam.Component },
    ])

    await router.push('/one')
    await router.push('/foo')
    expect(WithParam.guardContext).toHaveBeenCalledExactlyOnceWith(0)
  })
})
