export interface User {
  id: number
  name: string
  photoURL: string
}

export async function getUserById(
  _id: string | number | string[],
  _options?: { signal?: AbortSignal }
) {
  return {} as User
}
export async function getUserList() {
  return [] as User[]
}

export async function getCommonFriends(
  _userAId: string | number | string[],
  _userBId: string | number | string[]
) {
  return [] as User[]
}

export async function getCurrentUser() {
  return {} as User
}

export async function getFriends(_id: string | number | string[]) {
  return [] as User[]
}

export async function getIssues(
  _projectId: string,
  _options?: { cursor?: number; signal?: AbortSignal }
) {
  return { issues: [] as User[], nextCursor: undefined as number | undefined }
}
