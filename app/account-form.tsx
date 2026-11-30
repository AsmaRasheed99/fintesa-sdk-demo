'use client'

import { useActionState } from 'react'
import { login, register } from './actions'

export function AccountForm({ signup }: { signup: boolean }) {
  const [error, action, pending] = useActionState(signup ? register : login, null)

  return (
    <form className="login-form" action={action}>
      <label>Email<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      <label>Password<input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} maxLength={128} required /></label>
      {signup && <p className="form-hint">Use at least 8 characters.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button primary" disabled={pending}>{pending ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
    </form>
  )
}
