import { createWebHistory } from 'vue-router'
import { experimental_createRouter } from 'vue-router/experimental'
import { resolver, handleHotUpdate } from 'vue-router/auto-resolver'
import { auth } from './data/auth'

export const router = experimental_createRouter({
  history: createWebHistory(),
  resolver,
})

if (import.meta.hot) {
  handleHotUpdate(router)
}

router.beforeEach(to => {
  if (to.meta.requiresAuth && !auth.loggedIn) {
    return { name: 'home', query: { redirect: [to.fullPath] } }
  }
})

router.afterEach((to, _from, failure) => {
  if (failure) console.log('╳', failure)
  else console.log(`✔️ ${to.fullPath}`)
  document.title = `${to.meta.title ?? String(to.name)} | React Router Playground`
})

router.onError(error => console.error('❌', error))
