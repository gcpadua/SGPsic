const injectedEnv = typeof __SGPSIC_ENV__ !== 'undefined' ? __SGPSIC_ENV__ : {}

const githubRepoUrl = String(
  injectedEnv.githubRepoUrl || import.meta.env.VITE_GITHUB_REPO_URL || ''
)
  .trim()
  .replace(/\/+$/, '')

const githubIssuesUrl =
  String(injectedEnv.githubIssuesUrl || import.meta.env.VITE_GITHUB_ISSUES_URL || '').trim() ||
  (githubRepoUrl ? `${githubRepoUrl}/issues` : '')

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
  feedbackFormUrl: String(
    injectedEnv.feedbackFormUrl || import.meta.env.VITE_FEEDBACK_FORM_URL || ''
  ).trim(),
  githubRepoUrl,
  githubIssuesUrl,
  buildVersion: String(injectedEnv.buildVersion || '').trim(),
}
