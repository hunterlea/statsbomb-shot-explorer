import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Fills in the site's own address and writes robots.txt and sitemap.xml.
 *
 * Set SITE_URL (for example https://shots.example.com) in the environment or
 * in web/.env.production.local when building for the live site. Share
 * previews need full addresses, so the canonical link, og:url and the
 * sitemap are only written when SITE_URL is set.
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
