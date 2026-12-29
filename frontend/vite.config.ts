import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from "vite-tsconfig-paths";
import { resolve } from 'node:path'

// Dirección pública del sitio: canonical, Open Graph, robots.txt y sitemap salen de aquí.
const SITE_URL = (process.env.SITE_URL ?? 'https://canjea.usiv.cl').replace(/\/$/, '')

/**
 * SEO: la portada (index.html) es HTML estático e indexable; la app (app.html) es privada.
 * Este plugin completa la dirección del sitio, genera robots.txt y sitemap.xml,
 * y en desarrollo sirve la app en todas las rutas salvo la portada (como _redirects en Cloudflare).
 */
function seo(): Plugin {
  return {
    name: 'canjea-seo',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', SITE_URL),
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_URL}/</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>\n</urlset>\n`,
      })
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split('?')[0] ?? '/'
        if (path !== '/' && path !== '/index.html' && !path.includes('.') && !path.startsWith('/@') && !path.startsWith('/api/')) req.url = '/app.html'
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  build: {
    sourcemap: 'hidden',
    rollupOptions: {
      input: { index: resolve(__dirname, 'index.html'), app: resolve(__dirname, 'app.html') },
    },
  },
  server: {
    // En desarrollo, la API de vales la sirve `npm run pages:dev` (wrangler) en el puerto 8788.
    proxy: {
      '/api/vales': 'http://localhost:8788',
    },
  },
  plugins: [
    seo(),
    react({
      babel: {
        plugins: [
          'react-dev-locator',
        ],
      },
    }),
    tsconfigPaths()
  ],
})
