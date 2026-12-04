import { RouterLink, useRoute } from '../router-react'

export default function NotFound() {
  const route = useRoute('/[...path]')
  return (
    <section>
      <h2>Not found</h2>
      <p>
        Nothing at <code>/{route.params.path}</code>.{' '}
        <RouterLink to="/">Go home</RouterLink>
      </p>
    </section>
  )
}
