import Link from 'next/link'
import { redirect } from 'next/navigation'
import { currentUser } from '../lib/auth'
import { AccountForm } from './account-form'

export async function AccountScreen({ signup }: { signup: boolean }) {
  if (await currentUser()) redirect('/account')

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="account-title">
        <h1 id="account-title">{signup ? 'Create an account' : 'Sign in'}</h1>
        <AccountForm signup={signup} />
        <p className="account-switch">{signup ? 'Already have an account?' : 'New here?'}{' '}
          <Link href={signup ? '/' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </section>
    </main>
  )
}
