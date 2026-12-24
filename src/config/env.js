const injectedEnv = typeof __SGPSIC_ENV__ !== 'undefined' ? __SGPSIC_ENV__ : {}

export const APP_ENV = {
  googleClientId: String(
    injectedEnv.googleClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim(),
  siteUrl: String(injectedEnv.siteUrl || import.meta.env.VITE_SITE_URL || '')
    .trim()
    .replace(/\/+$/, ''),
  contactEmail: String(
    injectedEnv.contactEmail || import.meta.env.VITE_CONTACT_EMAIL || ''
  ).trim(),
}
