import { definePage } from 'vue-router/experimental'
import { useRoute, useRouter } from '../router-react'

definePage({
  name: 'search',
  params: {
    query: {
      q: { default: '' },
      page: { parser: 'int', default: 1 },
      haha: 'bool',
    },
  },
})

export default function Search() {
  const router = useRouter()
  const route = useRoute('search')
  // parsed by the query matchers of the route record
  const { q, page } = route.params

  const go = (params: { q: string; page: number }, replace = false) =>
    router[replace ? 'replace' : 'push']({ name: 'search', params })

  return (
    <section>
      <h2>Search</h2>
      <input
        value={q}
        placeholder="Search..."
        onChange={e => go({ q: e.target.value, page: 1 }, true)}
      />
      <p>
        Results for <code>{q || '(nothing)'}</code>, page {page}
      </p>
      <button disabled={page <= 1} onClick={() => go({ q, page: page - 1 })}>
        Previous
      </button>{' '}
      <button onClick={() => go({ q, page: page + 1 })}>Next</button>
    </section>
  )
}
