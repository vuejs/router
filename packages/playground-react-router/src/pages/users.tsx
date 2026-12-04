import { RouterLink, RouterView } from '../router-react'
import { users } from '../data/users'

export default function UsersLayout() {
  return (
    <section>
      <h2>Users</h2>
      <nav>
        <RouterLink to="/users">All</RouterLink>
        {users.map(user => (
          <RouterLink
            key={user.id}
            to={{ name: 'user', params: { id: user.id } }}
          >
            {user.name}
          </RouterLink>
        ))}
      </nav>
      <RouterView />
    </section>
  )
}
