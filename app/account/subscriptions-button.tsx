'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createCustomerPortal, type CustomerPortal, type PortalSession } from '@asma-attili/alder-quay-portal-test'

const sessionErrors = new Map([
  ['portal_config_missing', 'Add your local Fintesa merchant key to .env.local, then restart the app.'],
  ['origin_forbidden', 'Open the site at the address configured in APP_ORIGIN.'],
  ['origin_not_approved', 'Allow this website in Fintesa under Settings → API Integration → Customer Portal.'],
  ['sign_in_required', 'Sign in again to open your subscriptions.'],
])

function sessionErrorMessage(code: string) {
  return sessionErrors.get(code) ?? 'Check the local Fintesa settings and try again.'
}

export function SubscriptionsButton({ portalOrigin, reopen, portalError, initiallyEmpty = false }: {
  portalOrigin: string, reopen: boolean, portalError?: string, initiallyEmpty?: boolean
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const portal = useRef<CustomerPortal | null>(null)
  const sessionRequest = useRef<AbortController | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(() => portalError ? sessionErrorMessage(portalError) : null)
  const [empty, setEmpty] = useState(initiallyEmpty)

  const openPortal = useCallback(async () => {
    const target = container.current
    if (!target || sessionRequest.current) return

    const controller = new AbortController()
    const { signal } = controller
    sessionRequest.current = controller
    setLoading(true)
    setError(null)
    setEmpty(false)
    const timeout = window.setTimeout(() => controller.abort(), 15_000)

    try {
      portal.current?.unmount()
      portal.current = null
      // Next.js authenticates the user and calls Fintesa with the server-only secret.
      // Fetch the URLs before creating the SDK; the SDK never requests sessions.
      const response = await fetch('/api/portal-session', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
      })
      const body = await response.json().catch(() => null)
      if (signal.aborted) throw signal.reason
      if (!response.ok) {
        setError(sessionErrorMessage(body?.error))
        return
      }
      if (body?.status === 'empty') {
        setEmpty(true)
        return
      }
      if (!body || typeof body.sessionUrl !== 'string' || typeof body.directUrl !== 'string' ||
          !Number.isInteger(body.expiresIn) || body.expiresIn < 1 || body.expiresIn > 300) {
        setError('The server returned an invalid portal session. Try again.')
        return
      }
      const session: PortalSession = body
      function returnToSubscriptions() {
        if (portal.current !== instance) return
        portal.current = null
        instance.unmount()
        trigger.current?.focus({ preventScroll: true })
      }

      const instance: CustomerPortal = createCustomerPortal({
        portalOrigin,
        allowLocalhost: portalOrigin.startsWith('http://'),
        sessionUrl: session.sessionUrl,
        directUrl: session.directUrl,
        expiresIn: session.expiresIn,
        onClose: returnToSubscriptions,
        onSessionExpired: returnToSubscriptions,
        onError() {
          // The SDK reports both inline request errors and terminal failures here.
          // Only a terminal failure has already removed the iframe.
          if (!target.querySelector('iframe')) returnToSubscriptions()
        },
      })
      portal.current = instance
      await instance.mount(target)
    } catch {
      if (sessionRequest.current === controller) {
        setError(signal.aborted
          ? 'Opening subscriptions took too long. Click Subscriptions to try again.'
          : 'Could not open subscriptions. Click Subscriptions to try again.')
      }
    } finally {
      window.clearTimeout(timeout)
      if (sessionRequest.current === controller) {
        sessionRequest.current = null
        setLoading(false)
      }
    }
  }, [portalOrigin])

  useEffect(() => {
    setLoading(false)
    return () => {
      sessionRequest.current?.abort()
      sessionRequest.current = null
      portal.current?.unmount()
      portal.current = null
    }
  }, [portalOrigin])

  useEffect(() => {
    if (reopen) openPortal()
  }, [openPortal, reopen])

  return (
    <>
      <form  action="/api/portal-session" method="post" onSubmit={event => {
        if (!container.current) return
        event.preventDefault()
        void openPortal()
      }}>
        <button ref={trigger} className="button" type="submit" disabled={loading}>
          {loading ? 'Opening subscriptions…' : 'Subscriptions'}
        </button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {empty && <section role="status">
        <h2>No subscriptions yet</h2>
        <p>Your subscriptions will appear here after you subscribe.</p>
      </section>}
      <div className="subscriptions-portal" ref={container} />
    </>
  )
}
