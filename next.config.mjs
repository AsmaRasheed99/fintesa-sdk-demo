import { fileURLToPath } from 'node:url'

export default {
  agentRules: false,
  devIndicators: false,
  turbopack: {
    // The updated SDK is a sibling package in this checkout.
    root: fileURLToPath(new URL('..', import.meta.url)),
  },
}
