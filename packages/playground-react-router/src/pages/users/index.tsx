import { RouterLink } from '../../router-react'
import { users } from '../../data/users'

export default function UserList() {
  return (
    <ul>
      {users.map(user => (
        <li key={user.id}>
          <RouterLink to={`/users/${user.id}`}>{user.name}</RouterLink>
        </li>
      ))}
    </ul>
  )
}
