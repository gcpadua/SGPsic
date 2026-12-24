# SGPsic

**SGPsic** is a serverless, **Local-First**, offline-capable Single Page Application (SPA) designed for psychology clinic management. All clinical, patient, scheduling, and financial data is processed and stored locally in the user's browser using SQLite compiled to WebAssembly (`sql.js`) persisted in `IndexedDB`, with optional automatic cloud backup and multi-device synchronization via the user's personal Google Drive.

**Live App:** [https://sgpsic.pages.dev/](https://sgpsic.pages.dev/)

---

## Main Features

* **Painel (Dashboard):**
  * Displays a daily overview of scheduled appointments, highlights the next upcoming session of the day, and lists all appointments scheduled for today.
* **Pacientes (Patient Management):**
  * Register and edit patients with conditional validation for adults (`phone` and `cpf` required) and minors (`is_minor`, requiring guardian name, CPF, and phone).
  * **Auto-Save Drafts:** Unsaved form changes are automatically persisted in `localStorage` and restored on reload.
  * **Multi-Agendar:** Schedule recurring weekly appointments at the same day of the week, time, duration, and session price across multiple weeks at once.
* **Agenda (Timeline & Calendar):**
  * **Dia & Semana (Day & Week Views):** Vertical 24-hour timeline (`00:00` to `23:59`) with sticky day headers, automatic focus on `12:00`, horizontal scrolling on smaller screens, a live current-time indicator line, and 15-minute click-to-schedule snapping.
  * **Mês (Month View):** Calendar view displaying daily session counts; clicking any day switches directly to that day's timeline.
  * **Quick Navigation:** Navigate across periods (`Anterior` / `Próximo`) or jump back to the current date (`Hoje`).
* **Sessões (Appointments Management):**
  * View and filter all appointments by patient and date range.
  * Single and batch selection actions to mark sessions as completed (`Realizado`) or delete sessions, protected by confirmation modals, plus quick access to fill or edit the session's clinical record.
* **Prontuários (Clinical Records):**
  * Search and fill clinical evolution notes (`Observações`) for appointments.
  * Defaults to the last 30 days (hiding future appointments) and includes a filter for past sessions that have not yet been filled out.
* **Resumo (Financial & Patient Evolution Reports + Excel Export):**
  * Switch between **Financeiro** (total sessions, completed sessions, and total amount per patient) and **Evolução de pacientes** (chronological clinical notes per patient).
  * Export either view directly to an Excel spreadsheet (`.xlsx`) using SheetJS.
* **Configurações, Backup & Google Drive Sync:**
  * **User Preferences:** Update the psychologist's name, configure the default session value for new patients, and override the display layout mode (**Automático**, **Computador**, or **Celular**).
  * **Local Backup & Restore:** Export the entire SQLite database as a `.sqlite` file or restore from a previously exported file (available both in Settings and on the initial Welcome screen).
  * **Google Drive Synchronization:** Automatic sync after every database change using the restricted `drive.file` scope:
    * Rotates the previous remote database to `sgpsic_database.sqlite.old` before uploading the new `sgpsic_database.sqlite`.
    * Displays a bottom-right circular upload progress indicator (`0%`–`100%`) and prevents closing the browser tab while syncing.
    * Detects out-of-sync databases on startup (and when re-authenticating expired sessions) and displays a side-by-side comparison modal before replacing or overwriting data.
* **Public Legal Pages:**
  * Publicly accessible Privacy Policy (`/privacy`) and Terms of Service (`/tos`) routes compliant with Google OAuth Limited Use requirements.

---

## Tech Stack

* **Framework:** Vue 3 (`<script setup>` Composition API) + Vite
* **Routing:** Vue Router 4
* **Database:** `sql.js` (SQLite in WebAssembly) + `idb-keyval` (`IndexedDB` persistence)
* **Date Utilities:** `date-fns`
* **Spreadsheet Export:** SheetJS (`xlsx`)
* **Deployment:** Cloudflare Workers / Pages (`wrangler.jsonc`)

---

## Development Environment Setup

### 1. Prerequisites

* **Node.js** (v18+ or v20+ recommended)
* **npm** (v9+ recommended)

### 2. Install Dependencies

Clone the repository and install the project dependencies:

```bash
npm install
```

*(Note: SheetJS is installed from the official SheetJS CDN tarball `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, which is already configured in `package.json`.)*

### 3. Run the Development Server

Start the local Vite development server with Hot Module Replacement (HMR):

```bash
npm run dev
```

The application will be available at `http://localhost:5173`.

### 4. Environment Variables (Google Drive, SEO & Contact)

All deployment-specific configuration is injected via environment variables at build time (see `.env.example`). Copy `.env.example` to `.env` for local development:

```bash
cp .env.example .env
```

Supported variables (both `VITE_*` and unprefixed names are accepted by `vite.config.js`):

| Variable | Fallback | Purpose |
| :--- | :--- | :--- |
| `VITE_GOOGLE_CLIENT_ID` | `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Web Client ID used for Google Drive backup & sync (`drive.file` scope). |
| `VITE_GOOGLE_SITE_VERIFICATION` | `GOOGLE_SITE_VERIFICATION` | Value injected into `<meta name="google-site-verification" content="..." />` in `index.html`. |
| `VITE_SITE_URL` | `SITE_URL`, `CF_PAGES_URL` | Canonical production URL (e.g. `https://example.com`) used for `<link rel="canonical">`, `og:url`, `robots.txt`, and `sitemap.xml`. |
| `VITE_CONTACT_EMAIL` | `CONTACT_EMAIL` | Contact email displayed on `/privacy` and `/tos`. |
| `VITE_FEEDBACK_FORM_URL` | `FEEDBACK_FORM_URL` | Feedback / bug report form URL (e.g. Google Forms) displayed in Settings, `/privacy`, and `/tos`. |
| `VITE_GITHUB_REPO_URL` | `GITHUB_REPO_URL` | Public Git repository URL displayed in Settings, `/privacy`, and `/tos`. |
| `VITE_GITHUB_ISSUES_URL` | `GITHUB_ISSUES_URL` | Optional issues URL override (defaults to `${VITE_GITHUB_REPO_URL}/issues`). |

* To test Google Drive synchronization locally, ensure `http://localhost:5173` is listed under **Authorized JavaScript origins** in your Google Cloud Console OAuth 2.0 Client ID settings.
* When deploying to production (e.g., Cloudflare Pages), add your production domain to **Authorized JavaScript origins** as well.

### 5. Build & Preview for Production

Compile and minify the application for production into the `./dist` directory:

```bash
npm run build
```

Preview the production build locally using Vite or Wrangler:

```bash
npm run preview
# or with Cloudflare Wrangler:
npx wrangler preview
```

### 6. Deploy to Cloudflare Pages

1. Connect this repository in the Cloudflare Dashboard under **Workers & Pages → Create → Pages**.
2. Configure build settings:
   * **Build command:** `npm run build`
   * **Build output directory:** `dist`
3. Add your environment variables under **Settings → Variables and Secrets** (for Production and, if desired, Preview).
4. Trigger a new deployment (in Cloudflare Pages, Vite reads Variables and Secrets during `npm run build`, so any variable change requires a fresh deploy to take effect).

Alternatively, deploy static assets with Wrangler (`wrangler.jsonc`):

```bash
npm run build
npx wrangler deploy
```
