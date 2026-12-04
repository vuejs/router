import { definePage } from 'vue-router/experimental'

definePage({ meta: { title: 'About' } })

export default function About() {
  return (
    <section>
      <h2>About</h2>
      <p>
        A React playground for the experimental router of vue-router. The router
        core comes from <code>vue-router/experimental</code>; the React bindings
        live in <code>src/router-react</code>.
      </p>
    </section>
  )
}
