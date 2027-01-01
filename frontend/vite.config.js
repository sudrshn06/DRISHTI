import { defineConfig, loadEnv } from 'vite'
import { approvedDestination } from './src/services/sessionState.js'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const api = env.VITE_API_BASE_URL
  const relativeApi = /^\/(?![\\/])/.test(api || '')
  const portal = env.VITE_EXTERNAL_COMPLAINT_PORTAL_URL
  if (command === 'build' && ((api && !relativeApi && !approvedDestination(api)) || (portal && !approvedDestination(portal)))) {
    throw new Error('Release API and complaint destinations must use HTTPS without embedded credentials.')
  }
  const connect = relativeApi ? '' : api ? new URL(api).origin : 'https://*:8000'
  return {
    plugins: [react(), tailwindcss(), {
      name: 'release-content-policy',
      apply: 'build',
      transformIndexHtml() {
        return [{ tag: 'meta', injectTo: 'head-prepend', attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ${connect}; object-src 'none'; base-uri 'none'; form-action 'self'`,
        } }]
      },
    }],
    server: {
      watch: {
        usePolling: true
      }
    }
  }
})

