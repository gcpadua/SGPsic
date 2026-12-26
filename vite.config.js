import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

function normalizeSiteUrl(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
}

function buildRobotsTxt(siteUrl) {
  const lines = ['User-agent: *', 'Allow: /']
  if (siteUrl) {
    lines.push('', `Sitemap: ${siteUrl}/sitemap.xml`)
  }
  return `${lines.join('\n')}\n`
}

function buildSitemapXml(siteUrl) {
  if (!siteUrl) return ''
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${siteUrl}/privacy</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${siteUrl}/tos</loc>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>
`
}

function sgpsicEnvPlugin({ googleSiteVerification, siteUrl, buildVersion, builtAt }) {
  const versionPayload = JSON.stringify({
    version: buildVersion,
    builtAt,
  })

  return {
    name: 'sgpsic-env-injection',
    transformIndexHtml() {
      const tags = []

      if (googleSiteVerification) {
        tags.push({
          tag: 'meta',
          attrs: {
            name: 'google-site-verification',
            content: googleSiteVerification,
          },
          injectTo: 'head',
        })
      }

      if (siteUrl) {
        tags.push(
          {
            tag: 'link',
            attrs: {
              rel: 'canonical',
              href: `${siteUrl}/`,
            },
            injectTo: 'head',
          },
          {
            tag: 'meta',
            attrs: {
              property: 'og:url',
              content: `${siteUrl}/`,
            },
            injectTo: 'head',
          }
        )
      }

      return tags
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0]
        if (pathname === '/robots.txt') {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(buildRobotsTxt(siteUrl))
          return
        }
        if (pathname === '/sitemap.xml' && siteUrl) {
          res.setHeader('Content-Type', 'application/xml; charset=utf-8')
          res.end(buildSitemapXml(siteUrl))
          return
        }
        if (pathname === '/version.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
          res.end(versionPayload)
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: buildRobotsTxt(siteUrl),
      })

      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${versionPayload}\n`,
      })

      if (siteUrl) {
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: buildSitemapXml(siteUrl),
        })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  const getEnv = (...keys) => {
    for (const key of keys) {
      const value = process.env[key] || env[key]
      if (value && String(value).trim()) {
        return String(value).trim()
      }
    }
    return ''
  }

  const googleClientId = getEnv('VITE_GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_ID')
  const googleSiteVerification = getEnv(
    'VITE_GOOGLE_SITE_VERIFICATION',
    'GOOGLE_SITE_VERIFICATION'
  )
  const siteUrl = normalizeSiteUrl(getEnv('VITE_SITE_URL', 'SITE_URL', 'CF_PAGES_URL'))
  const contactEmail = getEnv('VITE_CONTACT_EMAIL', 'CONTACT_EMAIL')
  const feedbackFormUrl = getEnv('VITE_FEEDBACK_FORM_URL', 'FEEDBACK_FORM_URL')
  const githubRepoUrl = normalizeSiteUrl(getEnv('VITE_GITHUB_REPO_URL', 'GITHUB_REPO_URL'))
  const githubIssuesUrl =
    getEnv('VITE_GITHUB_ISSUES_URL', 'GITHUB_ISSUES_URL') ||
    (githubRepoUrl ? `${githubRepoUrl}/issues` : '')

  const builtAt = new Date().toISOString()
  const commitPrefix = String(process.env.CF_PAGES_COMMIT_SHA || mode || 'local')
    .trim()
    .slice(0, 8)
  const buildVersion = `${commitPrefix}-${Date.now()}`

  return {
    plugins: [
      vue(),
      sgpsicEnvPlugin({
        googleSiteVerification,
        siteUrl,
        buildVersion,
        builtAt,
      }),
    ],
    optimizeDeps: {
      exclude: ['@wllama/wllama'],
    },
    worker: {
      format: 'es',
    },
    define: {
      __SGPSIC_ENV__: JSON.stringify({
        googleClientId,
        siteUrl,
        contactEmail,
        feedbackFormUrl,
        githubRepoUrl,
        githubIssuesUrl,
        buildVersion,
      }),
    },
  }
})
