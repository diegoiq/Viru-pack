import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg'],
      manifest: {
        name: 'VirutaControl Misiones',
        short_name: 'VirutaControl',
        description:
          'Control de galpón, prensa hidráulica, termosellado, estiba en pallets y rendimientos para viruta prensada.',
        theme_color: '#1b4332',
        background_color: '#f5f3ee',
        display: 'standalone',
        orientation: 'any',
        lang: 'es-AR',
        start_url: '/',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
      },
    }),
  ],
})
