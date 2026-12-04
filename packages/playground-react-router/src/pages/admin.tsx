import { definePage } from 'vue-router/experimental'

definePage({ meta: { requiresAuth: true } })

export default function Admin() {
  return (
    <section>
      <h2>Admin</h2>
      <p>
        A global <code>beforeEach()</code> guard protects this page.
      </p>
    </section>
  )
}
