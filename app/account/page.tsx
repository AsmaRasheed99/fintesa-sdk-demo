import { redirect } from 'next/navigation'
import { currentUser } from '../../lib/auth'
import { portalOrigin } from '../../lib/fintesa'
import { logout } from '../actions'
import { SubscriptionsButton } from './subscriptions-button'

export default async function AccountPage({ searchParams }: {
  searchParams: Promise<{ fintesa_portal?: string | string[], portal_error?: string | string[], portal_state?: string | string[] }>
}) {
  const user = await currentUser()
  if (!user) redirect('/')
  const { fintesa_portal: paymentReturn, portal_error: portalError, portal_state: portalState } = await searchParams

  return (
    <main className="login-shell account-shell">
      <header className="login-card" aria-labelledby="account-title">
        <p className="account-email">{user.email}</p>
         <form action={logout}><button className="button">Sign out</button></form>
      </header>
      <section className=" subscriptions-card" aria-label="Subscriptions">
        <SubscriptionsButton
          portalOrigin={portalOrigin}
          reopen={paymentReturn === 'returned' || paymentReturn === 'canceled'}
          portalError={typeof portalError === 'string' ? portalError : undefined}
          initiallyEmpty={portalState === 'empty'}
        />
      </section>
    </main>
  )
}
