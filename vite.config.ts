import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './', // works on any static host, including a sub-folder
  build: { assetsInlineLimit: 0 }, // no data: URLs, so the content security policy can stay strict
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,bin}'], maximumFileSizeToCacheInBytes: 3_000_000, globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*'], cleanupOutdatedCaches: true },
      manifest: {
        id: './', lang: 'en', name: 'ASCENSION', short_name: 'ASCENSION', description: 'Become what you were not.',
        display: 'standalone', orientation: 'any', background_color: '#06080f', theme_color: '#06080f',
        start_url: './', scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
