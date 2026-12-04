import { useState } from 'react'
import { auth } from '../router'
import { defineRouteComponent, useRoute, useRouter } from '../router-react'

export default defineRouteComponent(function Home() {
  const router = useRouter()
  const route = useRoute()
  const [loggedIn, setLoggedIn] = useState(auth.loggedIn)
  const redirect = ([] as unknown[]).concat(route.query.redirect)[0]

  return (
    <section>
      <h2>Home</h2>
      <p>
        This page is loaded eagerly. Other pages use <code>lazy()</code>.
      </p>
      <label>
        <input
          type="checkbox"
          checked={loggedIn}
          onChange={e => {
            auth.loggedIn = e.target.checked
            setLoggedIn(e.target.checked)
          }}
        />{' '}
        Logged in (needed for <code>/admin</code>)
      </label>
      {typeof redirect === 'string' && (
        <p>
          You were redirected from <code>{redirect}</code>.{' '}
          <button
            disabled={!loggedIn}
            onClick={() => router.push(redirect as `/${string}`)}
          >
            Go back
          </button>
        </p>
      )}
    </section>
  )
})
