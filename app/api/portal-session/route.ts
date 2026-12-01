import { currentUser } from '../../../lib/auth'
import { appOrigin, portalOrigin } from '../../../lib/fintesa'

const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

function redirectTo(location: URL) {
  return new Response(null, { status: 303, headers: { ...headers, Location: location.href } })
}

export async function POST(request: Request) {
  const formSubmission = request.headers.get('content-type')?.split(';', 1)[0] === 'application/x-www-form-urlencoded'

  function fail(error: string, status: number) {
    if (!formSubmission) return Response.json({ error }, { status, headers })
    const account = new URL('/account', appOrigin)
    account.searchParams.set('portal_error', error)
    return redirectTo(account)
  }

  function empty() {
    if (!formSubmission) return Response.json({ status: 'empty' }, { headers })
    const account = new URL('/account', appOrigin)
    account.searchParams.set('portal_state', 'empty')
    return redirectTo(account)
  }

  if (request.headers.get('origin') !== appOrigin) return fail('origin_forbidden', 403)

  const user = await currentUser()
  if (!user) return fail('sign_in_required', 401)

  const { FINTESA_MERCHANT_SECRET } = process.env
  if (!FINTESA_MERCHANT_SECRET) {
    return fail('portal_config_missing', 503)
  }

  const apiBase = (process.env.FINTESA_API_BASE || `${portalOrigin}/api/platform`).replace(/\/$/, '')
  const testMode = process.env.FINTESA_TEST_MODE === 'true'

  try {
    const response = await fetch(`${apiBase}/v1/integration/embed/customers/portal-sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FINTESA_MERCHANT_SECRET}`,
        'Content-Type': 'application/json',
        ...(testMode ? { 'X-Test-Mode': 'true' } : {}),
      },
      body: JSON.stringify({ customer_email: user.email, origin: appOrigin }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    })
    const raw = await response.text()
    let payload: any = null
    try { payload = raw ? JSON.parse(raw) : null } catch { payload = null }
    if (response.status === 404 && payload?.error === 'customer_not_found') return empty()
    if (!response.ok) {
      if (response.status === 403 && payload?.error === 'origin_not_approved') return fail('origin_not_approved', 403)
      const upstream = {
        status: response.status,
        error: payload?.error,
        message: payload?.message,
        contentType: response.headers.get('content-type') ?? undefined,
        server: response.headers.get('server') ?? undefined,
        cfMitigated: response.headers.get('cf-mitigated') ?? undefined,
        body: payload ? undefined : raw.slice(0, 400),
      }
      console.error('[portal-session] upstream error', JSON.stringify(upstream))
      if (!formSubmission) {
        return Response.json({ error: 'portal_unavailable', upstream }, { status: 502, headers })
      }
      return fail('portal_unavailable', 502)
    }

    if (payload?.status === 'empty') return empty()
    const { session_url, direct_url, expires_in } = payload || {}
    if (typeof session_url !== 'string' || typeof direct_url !== 'string' ||
        !Number.isInteger(expires_in) || expires_in < 1 || expires_in > 300) {
      return fail('invalid_portal_response', 502)
    }
    if (formSubmission) {
      const destination = URL.parse(direct_url)
      if (!destination || destination.origin !== portalOrigin || destination.pathname !== '/payment/embed/portal' ||
          destination.username || destination.password) {
        return fail('invalid_portal_response', 502)
      }
      return redirectTo(destination)
    }
    return Response.json({ sessionUrl: session_url, directUrl: direct_url, expiresIn: expires_in }, { headers })
  } catch (error) {
    console.error('[portal-session] upstream request failed', error instanceof Error ? error.message : String(error))
    return fail('portal_unavailable', 502)
  }
}
