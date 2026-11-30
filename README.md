# Merchant Account Demo

A standalone Next.js website with sign-up, sign-in, sign-out, and a protected account page. Accounts and sessions are stored in SQLite at `.data/accounts.sqlite` by default. Passwords are hashed with scrypt.

## Run locally

Use Node.js 22.13 or newer. From this directory:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000/signup](http://localhost:3000/signup) and create an account. The account page shows the email and the local account ID. Use `DATABASE_PATH` in `.env.local` if you want a different SQLite file.

## Open subscriptions with the published SDK

This demo expects the dedicated embed API and hosted portal routes described below. The backend must implement this contract for end-to-end use. See the [backend requirements guide](../docs/story-3-4-backend-guide.html).

1. Sign up as a merchant in Fintesa. For the local Fintesa stack, use [Fintesa sign-up](http://127.0.0.1:8000/signup).
2. In **Settings → API Integration → Customer Portal**, allow the exact Next.js origin, such as `http://localhost:3000`. If you change the website port, update the origin in Fintesa. The local Fintesa profile supports HTTP loopback origins.
3. In the local Fintesa dashboard, use a customer whose email matches your signed-in Next.js account, with Test mode off. To see subscriptions, that customer needs a subscription under the configured merchant.
4. Copy `.env.example` to `.env.local` if needed. Set `FINTESA_MERCHANT_SECRET` to the secret key for that local merchant. Keep it on the server. Customer ID and demo account ID environment variables are no longer required.
5. Restart Next.js and sign in. The account page imports `createCustomerPortal` from the local SDK dependency `../customer-portal-sdk`. Build that SDK with `npm run build` from its directory before installing the demo dependencies. Click **Subscriptions** to request a fresh session through `POST /api/portal-session` using the normal local Fintesa database.

The Next.js server calls `POST /v1/integration/embed/portal-sessions` with the server-only merchant secret and `{email, origin, return_url}`. The email comes from the signed-in server session, never request JSON. The backend resolves it within that merchant and environment. The browser waits for its response, then creates the SDK with `sessionUrl`, `directUrl`, and `expiresIn` already populated. It does not provide a `requestSession` callback.

Each click fetches fresh URLs and creates a new SDK instance. If the embed fails or the session expires, the portal closes and the customer can click **Subscriptions** to request a fresh session. Returning from payment authentication also requests fresh URLs before mounting. Navigating away aborts a pending request and unmounts the portal.

The hosted embed page is `/payment/embed/portal/embed`; standalone continuation is `/payment/embed/portal`. Both use `/v1/embed/customer-portal` for billing. Dashboard origins use `GET` and `PUT /v1/merchant/settings/api-integration/embed/portal-origins`. Email portal routes remain separate.

An email with no Fintesa customer record receives a successful empty result when the upstream response is `404 customer_not_found`. The account page shows **No subscriptions yet** and keeps the Subscriptions button available; it does not create a customer or mount an iframe. An explicit `200 {"status":"empty"}` is supported too. Normal form submissions return to `/account?portal_state=empty`. An existing customer with an empty subscription list sees the same message in the hosted portal. Other failures remain errors.
