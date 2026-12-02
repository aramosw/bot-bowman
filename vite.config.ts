import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      // woff2 too, so the display font works offline.
      // The link-preview image is for sites a link is shared on, not the app, so it isn't kept offline.
      workbox: { globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'], globIgnores: ['og-image.png'] },
      manifest: {
        name: 'Set & Split',
        short_name: 'Set & Split',
        description: 'Plan, log and review gym and swim training',
        lang: 'en-GB',
        theme_color: '#fbfcfd',
        background_color: '#fbfcfd',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
