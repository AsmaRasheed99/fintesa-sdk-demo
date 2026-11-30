'use server'

import { redirect } from 'next/navigation'
import { authenticate, createAccount, signIn, signOut } from '../lib/auth'

function credentials(formData: FormData) {
  const rawEmail = formData.get('email')
  const password = formData.get('password')
  if (typeof rawEmail !== 'string' || typeof password !== 'string' || !password || password.length > 128) return null
  const email = rawEmail.trim().toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return { email, password }
}

export async function register(_state: string | null, formData: FormData) {
  const input = credentials(formData)
  if (!input || input.password.length < 8) return 'Enter a valid email and a password of 8 to 128 characters.'
  const userId = await createAccount(input.email, input.password)
  if (!userId) return 'An account already exists for this email. Sign in to continue.'
  await signIn(userId)
  redirect('/account')
}

export async function login(_state: string | null, formData: FormData) {
  const input = credentials(formData)
  const userId = input && await authenticate(input.email, input.password)
  if (!userId) return 'Check your email and password and try again.'
  await signIn(userId)
  redirect('/account')
}

export async function logout() {
  await signOut()
  redirect('/')
}
