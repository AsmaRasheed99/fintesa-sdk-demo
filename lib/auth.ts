import 'server-only'
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cookies } from 'next/headers'

const deriveKey = promisify(scrypt)
const cookieName = 'merchant_demo_session'
const maxAge = 8 * 60 * 60
const dummySalt = '0'.repeat(32)
const dummyHash = '0'.repeat(128)

const demoEmail = process.env.DEMO_EMAIL?.trim().toLowerCase()
const demoPassword = process.env.DEMO_PASSWORD
const demoAccountId = process.env.DEMO_ACCOUNT_ID?.trim() || 'demo-account'
const demoEnabled = Boolean(demoEmail && demoPassword)

type Account = { id: string, email: string }
type Credentials = { password_salt: string, password_hash: string } & Pick<Account, 'id'>

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function database() {
  const { accountDatabase } = await import('./db')
  return accountDatabase()
}

function demoToken() {
  const payload = Buffer.from(demoEmail as string, 'utf8').toString('base64url')
  const signature = createHmac('sha256', demoPassword as string).update(payload).digest('base64url')
  return `demo.${payload}.${signature}`
}

function isDemoToken(token: string) {
  const expected = demoToken()
  return token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected))
}

async function passwordHash(password: string, salt: string) {
  return (await deriveKey(password, salt, 64)) as Buffer
}

export async function createAccount(email: string, password: string) {
  if (demoEnabled) return email === demoEmail ? demoAccountId : null
  const id = randomUUID()
  const salt = randomBytes(16).toString('hex')
  const hash = await passwordHash(password, salt)
  const result = (await database()).prepare(
    'INSERT INTO users (id, email, password_salt, password_hash) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING',
  ).run(id, email, salt, hash.toString('hex'))
  return Number(result.changes) === 1 ? id : null
}

export async function authenticate(email: string, password: string) {
  if (demoEnabled) return email === demoEmail && password === demoPassword ? demoAccountId : null
  const user = (await database()).prepare(
    'SELECT id, password_salt, password_hash FROM users WHERE email = ?',
  ).get(email) as Credentials | undefined
  const hash = await passwordHash(password, user?.password_salt ?? dummySalt)
  const matches = timingSafeEqual(hash, Buffer.from(user?.password_hash ?? dummyHash, 'hex'))
  return matches && user ? user.id : null
}

export async function signIn(userId: string) {
  const jar = await cookies()
  if (demoEnabled) {
    jar.set(cookieName, demoToken(), { httpOnly: true, sameSite: 'lax', path: '/', maxAge })
    return
  }
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const db = await database()
  const previous = jar.get(cookieName)?.value
  if (previous) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(previous))
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash(token), userId, now + maxAge * 1000)
  jar.set(cookieName, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge })
}

export async function currentUser(): Promise<Account | null> {
  const token = (await cookies()).get(cookieName)?.value
  if (!token) return null
  if (demoEnabled) {
    return isDemoToken(token) ? { id: demoAccountId, email: demoEmail as string } : null
  }
  const user = (await database()).prepare(
    'SELECT users.id, users.email FROM users JOIN sessions ON sessions.user_id = users.id ' +
    'WHERE sessions.token_hash = ? AND sessions.expires_at > ?',
  ).get(tokenHash(token), Date.now()) as Account | undefined
  return user ?? null
}

export async function signOut() {
  const jar = await cookies()
  const token = jar.get(cookieName)?.value
  if (demoEnabled) {
    jar.delete(cookieName)
    return
  }
  if (token) (await database()).prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token))
  jar.delete(cookieName)
}
