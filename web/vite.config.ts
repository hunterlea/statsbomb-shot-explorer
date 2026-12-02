import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Fills in SITE_URL and writes robots.txt and sitemap.xml. The canonical link,
 * og:url and the sitemap are only written when SITE_URL is set.
 */
function siteUrl(url: string): Plugin {
  const base = url.replace(/\/+$/, '')
  return {
    name: 'site-url',
    transformIndexHtml(html) {
      const canonical = base
        ? `<link rel="canonical" href="${base}/" />\n    <meta property="og:url" content="${base}/" />`
        : ''
      return html.replace('<!-- %SITE_CANONICAL% -->', canonical).replaceAll('%SITE_URL%', base)
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', ...(base ? ['', `Sitemap: ${base}/sitemap.xml`] : []), '']
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') })
      if (!base) return
      // One page: filtered views share the address, with their settings in the query string.
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${base}/</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>
</urlset>
`
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), siteUrl(env.SITE_URL ?? '')],
    // `@/x` is `src/x`. Keep in step with "paths" in tsconfig.app.json.
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: {
      // The thesis link shows "Coming soon" until public/thesis.pdf is there.
      'import.meta.env.HAS_THESIS': JSON.stringify(existsSync(fileURLToPath(new URL('./public/thesis.pdf', import.meta.url)))),
    },
    server: {
      // DuckDB-WASM fetches the Parquet files with HTTP range requests. Vite's
      // dev server does not advertise Accept-Ranges by default, which makes
      // DuckDB fall back to downloading whole files.
      headers: {
        'Accept-Ranges': 'bytes',
      },
    },
  }
})
