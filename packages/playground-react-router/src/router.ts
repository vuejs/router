import { createWebHistory } from 'vue-router'
import {
  experimental_createRouter,
  createFixedResolver,
  normalizeRouteRecord,
  MatcherPatternPathStatic,
  MatcherPatternPathDynamic,
  MatcherPatternQueryParam,
  PARAM_PARSER_INT,
  type EXPERIMENTAL_RouteRecordNormalized_Matchable,
} from 'vue-router/experimental'
import { lazy } from './router-react'
import Home from './pages/Home'

const r_home = normalizeRouteRecord({
  name: 'home',
  path: new MatcherPatternPathStatic('/'),
  components: { default: Home },
})

const r_about = normalizeRouteRecord({
  name: 'about',
  path: new MatcherPatternPathStatic('/about'),
  components: { default: lazy(() => import('./pages/About')) },
  meta: { title: 'About' },
})

const r_search = normalizeRouteRecord({
  name: 'search',
  path: new MatcherPatternPathStatic('/search'),
  query: [
    new MatcherPatternQueryParam('q', 'q', 'value', undefined, ''),
    new MatcherPatternQueryParam('page', 'page', 'value', PARAM_PARSER_INT, 1),
  ],
  components: { default: lazy(() => import('./pages/Search')) },
})

// layout without path: never matched alone
const r_users_layout = normalizeRouteRecord({
  components: { default: lazy(() => import('./pages/users/UsersLayout')) },
})

const r_users_list = normalizeRouteRecord({
  name: 'users',
  path: new MatcherPatternPathStatic('/users'),
  parent: r_users_layout,
  components: { default: lazy(() => import('./pages/users/UserList')) },
})

const r_users_detail = normalizeRouteRecord({
  name: 'user',
  path: new MatcherPatternPathDynamic(
    /^\/users\/([^/]+)$/i,
    { id: [PARAM_PARSER_INT] },
    ['users', 1]
  ),
  parent: r_users_layout,
  components: { default: lazy(() => import('./pages/users/UserDetail')) },
  // pass the params as props
  props: { default: true },
})

const r_editor = normalizeRouteRecord({
  name: 'editor',
  path: new MatcherPatternPathStatic('/editor'),
  components: { default: lazy(() => import('./pages/Editor')) },
})

const r_admin = normalizeRouteRecord({
  name: 'admin',
  path: new MatcherPatternPathStatic('/admin'),
  meta: { requiresAuth: true },
  components: { default: lazy(() => import('./pages/Admin')) },
})

const r_not_found = normalizeRouteRecord({
  name: 'not-found',
  path: new MatcherPatternPathDynamic(/^\/(.*)$/, { path: [] }, [0], null),
  components: { default: lazy(() => import('./pages/NotFound')) },
})

export const router = experimental_createRouter({
  history: createWebHistory(),
  resolver: createFixedResolver<EXPERIMENTAL_RouteRecordNormalized_Matchable>([
    r_home,
    r_about,
    r_search,
    r_users_list,
    r_users_detail,
    r_editor,
    r_admin,
    r_not_found,
  ]),
})

export const auth = { loggedIn: false }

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
