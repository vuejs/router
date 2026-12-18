import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

const apiCode = fs.readFileSync(join(__dirname, './code/api.ts'), 'utf-8')
const typedRouterDts = fs.readFileSync(
  join(__dirname, './code/typed-router.ts'),
  'utf-8'
)

export const usersLoaderCode = `
import { defineBasicLoader } from 'vue-router/experimental'

${apiCode}

export const useUserData = defineBasicLoader((route) => getUserById(route.params.id as string))
export const useUserList = defineBasicLoader(() => getUserList())

export { User, getUserById, getUserList }
`

const usersQueryCode = `
import { defineQueryOptions } from '@pinia/colada'
import { getUserById } from '../api'

export const userQuery = defineQueryOptions((id: string) => ({
  key: ['users', id],
  query: () => getUserById(id),
}))
`

const issuesQueryCode = `
import { defineInfiniteQueryOptions } from '@pinia/colada'
import { getIssues } from '../api'

export const issuesQuery = defineInfiniteQueryOptions((projectId: string) => ({
  key: ['projects', projectId, 'issues'],
  query: ({ pageParam }) => getIssues(projectId, { cursor: pageParam }),
  initialPageParam: 0,
  getNextPageParam: lastPage => lastPage.nextCursor,
}))
`

export const extraFiles = {
  '@/stores/index.ts': fs.readFileSync(
    join(__dirname, './code/stores.ts'),
    'utf-8'
  ),

  'shims-vue.d.ts': `
declare module '*.vue' {
  import { defineComponent } from 'vue'
  export default defineComponent({})
}
`.trimStart(),

  // Docs examples use the router globals registered by the app.
  'globals.d.ts': `
declare global {
  const useRoute: typeof import('vue-router').useRoute
  const RouterLink: typeof import('vue-router').RouterLink
}

export {}
`.trimStart(),

  // 'router.ts': typedRouterFileAsModule,
  'typed-router.d.ts': typedRouterDts,
  'api/index.ts': apiCode,
  '../api/index.ts': apiCode,
  'loaders/users.ts': usersLoaderCode,
  '@/queries/users.ts': usersQueryCode,
  '@/queries/issues.ts': issuesQueryCode,
}

// Routes declared in ./code/typed-router.ts. Twoslash compiles every block as
// `index.vue`, so `_RouteFileInfoMap` selects one of these per block.
const typedRoutes = new Set([
  '/',
  '/books/[id]',
  '/users',
  '/users/[id]',
  '/users/[id]/edit',
  '/users/[id=int]',
  '/[projectId]/issues',
])

export function typedRouterForRoute(route?: string): string {
  if (!route || !typedRoutes.has(route)) return typedRouterDts

  return `${typedRouterDts}
declare module 'vue-router/auto-routes' {
  export interface _RouteFileInfoMap {
    'index.vue': {
      routes: '${route}'
      views: never
      pathParamNames: string
    }
  }
}
`
}
