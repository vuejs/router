import { createRouter, type RouterHistory } from 'vue-router'
import { createNavigationHistory } from 'vue-router/experimental'
import { createApp } from 'vue'

declare global {
  interface Window {
    // set by specs to make guards reject navigations
    blockedPath?: string
  }
}

const Long = {
  template: `<div id="long" style="height: 3000px">long <a id="bottom-link" href="#bottom">#bottom</a><p id="bottom" style="margin-top: 2000px">bottom</p></div>`,
}

const router = createRouter({
  // the router only uses the methods it has
  history: createNavigationHistory('/navigation-history') as RouterHistory,
  scrollBehavior: (_to, _from, savedPosition) =>
    savedPosition || { left: 0, top: 0 },
  routes: [
    { path: '/', component: { template: '<div>home</div>' } },
    { path: '/foo', component: { template: '<div>foo</div>' } },
    { path: '/bar', component: { template: '<div>bar</div>' } },
    { path: '/long', component: Long },
  ],
})

router.beforeEach(to => to.path !== window.blockedPath)

const app = createApp({
  template: `
    <pre id="fullPath">{{ $route.fullPath }}</pre>
    <router-link id="link-foo" to="/foo">/foo</router-link>
    <router-view />
  `,
})
app.use(router)

window.r = router
window.vm = app.mount('#app')
