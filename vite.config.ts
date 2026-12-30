import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command }) => ({
  // En GitHub Pages la app vive en /gym/; en Vercel (que define VERCEL=1) y en desarrollo, en la raíz.
  base: command === 'build' && !process.env.VERCEL ? '/gym/' : '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        // Los dibujos de los ejercicios no se bajan al instalar la app: cada uno queda guardado al verlo.
        globIgnores: ['**/ejercicios/**'],
        runtimeCaching: [
          {
            urlPattern: ({ sameOrigin, url }) => sameOrigin && /\/ejercicios\/[^/]+\.svg$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'ejercicios', expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
      manifest: {
        name: 'Gym',
        short_name: 'Gym',
        description: 'Registro de entrenamientos: peso, repeticiones y avance.',
        lang: 'es',
        id: 'gym',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#111315',
        theme_color: '#111315',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
}));
