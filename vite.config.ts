import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

// Client-only SPA served as Cloudflare Workers Static Assets (DESIGN.md D53).
// No COOP/COEP headers are set anywhere (ADR-0004).
export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
})
