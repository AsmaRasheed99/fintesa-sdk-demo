import 'server-only'

export const appOrigin = (process.env.APP_ORIGIN || 'http://localhost:3000').replace(/\/$/, '')
export const portalOrigin = (process.env.FINTESA_PORTAL_ORIGIN || 'http://127.0.0.1:8000').replace(/\/$/, '')
