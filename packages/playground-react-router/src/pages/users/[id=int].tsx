import { useState } from 'react'
import { RouterLink, useBeforeRouteUpdate } from '../../router-react'
import { users } from '../../data/users'
import { definePage } from 'vue-router/experimental'

definePage({ name: 'user', props: true })

// `id` comes from the route params (`definePage({ props: true })`)
export default function UserDetail({ id }: { id: number }) {
  const [updates, setUpdates] = useState(0)
  const user = users.find(u => u.id === id)

  // the component stays mounted when only the param changes
  useBeforeRouteUpdate(() => {
    setUpdates(n => n + 1)
  })

  return (
    <article>
      <h3>{user ? user.name : `Unknown user ${id}`}</h3>
      <p>
        <code>id</code> is a number: <code>{typeof id}</code>. Param updates
        while mounted: {updates}
      </p>
      <RouterLink to={{ name: 'user', params: { id: id + 1 } }}>
        Next user
      </RouterLink>
    </article>
  )
}
