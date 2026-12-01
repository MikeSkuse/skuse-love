import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({ plugins: [react(), tailwindcss(), cloudflare(), VitePWA({ registerType: 'autoUpdate', manifest: { name: 'Mike & Anna 29 November 2026', short_name: 'Mike & Anna 29 November 2026', description: 'Your companion for our wedding day', theme_color: '#4F2683', background_color: '#ffffff', display: 'standalone', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] }, workbox: { navigateFallback: null, importScripts: ['/sw-navigation.js'], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['**/sw-navigation.js'], runtimeCaching: [{ urlPattern: ({ request, url, sameOrigin }) => request.mode === 'navigate' && sameOrigin && !url.pathname.startsWith('/api/'), handler: 'NetworkFirst', options: { cacheName: 'page-navigations', precacheFallback: { fallbackURL: '/index.html' }, fetchOptions: { cache: 'no-cache' }, networkTimeoutSeconds: 5 } }] } })] });

