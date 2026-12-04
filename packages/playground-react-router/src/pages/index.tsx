import { useState } from 'react'
import { definePage } from 'vue-router/experimental'
import { auth } from '../data/auth'
import { useRoute, useRouter } from '../router-react'

definePage({ name: 'home' })

export default function Home() {
  const router = useRouter()
  const route = useRoute()
  const [loggedIn, setLoggedIn] = useState(auth.loggedIn)
  const redirect = ([] as unknown[]).concat(route.query.redirect)[0]

  return (
    <section>
      <h2>Home</h2>
      <p>
        Every page comes from <code>src/pages</code>; <code>definePage()</code>{' '}
        adds names, meta, params and props.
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
}
