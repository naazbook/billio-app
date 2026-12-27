import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: [
        'favicon.svg',
        'billio-mark.svg',
        'billio-wordmark.svg',
        'apple-touch-icon.png',
        'billio-og.png',
        'sounds/billio_admin.mp3',
        'sounds/billio_receipt.wav',
      ],
      manifest: {
        name: 'Billio — Receipt & Dispatch',
        short_name: 'Billio',
        description: 'Zero-VPS receipt and update distribution for book distributors.',
        theme_color: '#09090B',
        background_color: '#09090B',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/pwa-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Scan Receipt',
            short_name: 'Scan',
            url: '/admin/scan',
            icons: [{ src: '/pwa-icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Pending Buyers',
            short_name: 'Requests',
            url: '/admin/buyers?tab=pending',
            icons: [{ src: '/pwa-icon-192.png', sizes: '192x192' }],
          },
          {
            name: 'Your Receipts',
            short_name: 'Receipts',
            url: '/buyer',
            icons: [{ src: '/pwa-icon-192.png', sizes: '192x192' }],
          },
        ],
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            files: [
              {
                name: 'image',
                accept: ['image/*'],
              },
            ],
          },
        },
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
