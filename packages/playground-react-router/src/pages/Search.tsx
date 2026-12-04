import { useRoute, useRouter } from '../router-react'

export default function Search() {
  const router = useRouter()
  const route = useRoute()
  // parsed by the query matchers of the route record
  const { q, page } = route.params as unknown as { q: string; page: number }

  const go = (params: { q: string; page: number }, replace = false) =>
    router[replace ? 'replace' : 'push']({ name: 'search', params } as any)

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
