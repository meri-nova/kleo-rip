import { readFile, writeFile, access } from 'fs/promises'
import { join } from 'path'

const SESSION_PATH = join(process.cwd(), 'sessions', 'linkedin-cookies.json')

export interface Cookie {
  name: string
  value: string
  domain: string
  path: string
  expires?: number
  httpOnly?: boolean
  secure?: boolean
  sameSite?: 'Strict' | 'Lax' | 'None'
}

export async function saveSession(cookies: Cookie[]): Promise<void> {
  await writeFile(SESSION_PATH, JSON.stringify(cookies, null, 2))
}

export async function loadSession(): Promise<Cookie[] | null> {
  try {
    await access(SESSION_PATH)
    const data = await readFile(SESSION_PATH, 'utf-8')
    return JSON.parse(data)
  } catch {
    return null
  }
}

export async function hasValidSession(): Promise<boolean> {
  const cookies = await loadSession()
  if (!cookies || cookies.length === 0) return false

  const liAt = cookies.find(c => c.name === 'li_at')
  if (!liAt) return false

  // Check if session cookie is expired
  if (liAt.expires && liAt.expires > 0) {
    const expiresMs = liAt.expires * 1000
    if (Date.now() > expiresMs) return false
  }

  return true
}
