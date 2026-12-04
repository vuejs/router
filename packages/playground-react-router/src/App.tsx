import { RouterLink, RouterView, useRoute } from './router-react'

export default function App() {
  const route = useRoute()

  return (
    <>
      <header>
        <h1>React + experimental vue-router</h1>
        <nav>
          <RouterLink to="/">Home</RouterLink>
          <RouterLink to="/about">About</RouterLink>
          <RouterLink to={{ name: 'search', params: { q: 'router' } }}>
            Search
          </RouterLink>
          <RouterLink to="/users">Users</RouterLink>
          <RouterLink to={{ name: 'user', params: { id: 1 } }}>
            User 1
          </RouterLink>
          <RouterLink to="/editor">Editor</RouterLink>
          <RouterLink to="/admin">Admin</RouterLink>
          <RouterLink to="/does/not/exist">404</RouterLink>
        </nav>
      </header>

      <main>
        <RouterView />
      </main>

      <footer>
        <pre data-testid="route">
          {JSON.stringify(
            {
              name: route.name,
              fullPath: route.fullPath,
              params: route.params,
              query: route.query,
              hash: route.hash,
              meta: route.meta,
            },
            null,
            2
          )}
        </pre>
      </footer>
    </>
  )
}
