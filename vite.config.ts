import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `--mode demo` builds one self-contained HTML file with made-up data.
export default defineConfig(({ mode }) => mode === 'demo'
  ? { plugins: [react(), viteSingleFile()], define: { 'import.meta.env.VITE_DEMO': '"1"' }, build: { outDir: 'dist-demo', assetsInlineLimit: 1e8 }, publicDir: false }
  : {
    plugins: [react(), VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] }, // app shell only, never student data
      manifest: {
        name: 'Check in Class', short_name: 'Check in Class', lang: 'th', description: 'เช็คชื่อนักเรียนบนผังห้องเรียน',
        theme_color: '#547650', background_color: '#f7f8f3', display: 'standalone', start_url: '/',
        icons: [192, 512].flatMap((s) => (['any', 'maskable'] as const).map((purpose) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose }))),
      },
    })],
  })
