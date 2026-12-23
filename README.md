# Finance Tracker

<!-- CI & quality -->
[![CI](https://github.com/kostapchuk/finance-tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kostapchuk/finance-tracker/actions/workflows/ci.yml)
[![E2E tests](https://img.shields.io/github/check-runs/kostapchuk/finance-tracker/main?nameFilter=E2E%20Tests&label=e2e&logo=playwright)](https://github.com/kostapchuk/finance-tracker/actions/workflows/ci.yml)
[![Security & Quality](https://github.com/kostapchuk/finance-tracker/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/kostapchuk/finance-tracker/actions/workflows/security.yml)
[![CodeQL](https://github.com/kostapchuk/finance-tracker/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/kostapchuk/finance-tracker/actions/workflows/codeql.yml)
[![Lint GitHub Actions](https://github.com/kostapchuk/finance-tracker/actions/workflows/actionlint.yml/badge.svg?branch=main)](https://github.com/kostapchuk/finance-tracker/actions/workflows/actionlint.yml)
[![codecov](https://codecov.io/gh/kostapchuk/finance-tracker/graph/badge.svg)](https://codecov.io/gh/kostapchuk/finance-tracker)
[![Type coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Ftype-coverage.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/kostapchuk/finance-tracker/badge)](https://scorecard.dev/viewer/?uri=github.com/kostapchuk/finance-tracker)
[![Vulnerabilities](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Fvulnerabilities.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![Known Vulnerabilities (Snyk)](https://snyk.io/test/github/kostapchuk/finance-tracker/badge.svg)](https://snyk.io/test/github/kostapchuk/finance-tracker)

<!-- Lighthouse (mobile) & bundle size -->
[![Lighthouse performance](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Flighthouse-performance.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![Lighthouse accessibility](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Flighthouse-accessibility.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![Lighthouse best practices](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Flighthouse-best-practices.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![Lighthouse SEO](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Flighthouse-seo.json)](https://github.com/kostapchuk/finance-tracker/actions/workflows/badges.yml)
[![Bundle size](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fkostapchuk%2Ffinance-tracker%2Fbadges%2Fbundle-size.json)](.size-limit.mjs)

<!-- Deploy & product -->
[![Live demo](https://img.shields.io/badge/demo-live-success?logo=vercel)](https://finance-tracker-swart.vercel.app)
[![Deploy](https://github.com/kostapchuk/finance-tracker/actions/workflows/deploy.yml/badge.svg)](https://github.com/kostapchuk/finance-tracker/actions/workflows/deploy.yml)
[![Vercel deployment](https://img.shields.io/github/deployments/kostapchuk/finance-tracker/production?label=vercel&logo=vercel)](https://github.com/kostapchuk/finance-tracker/deployments/production)
[![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa)](https://finance-tracker-swart.vercel.app)
[![iOS Safari](https://img.shields.io/badge/iOS%20Safari-supported-000000?logo=safari&logoColor=white)](https://finance-tracker-swart.vercel.app)
[![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20RU-blue)](src/utils/i18n.ts)

<!-- Stack -->
[![Version](https://img.shields.io/github/package-json/v/kostapchuk/finance-tracker)](package.json)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Code style: Prettier](https://img.shields.io/badge/code%20style-prettier-ff69b4?logo=prettier&logoColor=white)](https://prettier.io/)
[![Linted with ESLint](https://img.shields.io/badge/linted%20with-ESLint-4B32C3?logo=eslint&logoColor=white)](eslint.config.js)

<!-- Maintenance -->
[![Dependabot](https://img.shields.io/badge/dependabot-enabled-025E8C?logo=dependabot)](.github/dependabot.yml)
[![Last commit](https://img.shields.io/github/last-commit/kostapchuk/finance-tracker)](https://github.com/kostapchuk/finance-tracker/commits/main)
[![Open issues](https://img.shields.io/github/issues/kostapchuk/finance-tracker)](https://github.com/kostapchuk/finance-tracker/issues)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](https://github.com/kostapchuk/finance-tracker/pulls)
[![License: AGPL-3.0](https://img.shields.io/github/license/kostapchuk/finance-tracker)](LICENSE)

A mobile-first Progressive Web App for personal money management with drag-and-drop transaction entry.

## Features

- **Mobile-first PWA** - Designed for iOS Safari, works on any modern browser
- **Drag-and-drop transactions** - Quick income/expense entry by dragging items
- **Multi-currency support** - Track accounts in different currencies with conversion
- **Loans & debts tracking** - Monitor money lent/borrowed with payment history
- **Monthly reports** - Spending by category, 6-month trends
- **Budget tracking** - Set and monitor category budgets
- **EN/RU localization** - Full bilingual support
- **Offline-first** - All data stored locally in IndexedDB
- **Installable** - Add to home screen as a native app

## Development

### Prerequisites

- Node.js 20+
- npm 10+

### Installation

```bash
npm ci
```

### Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server at localhost:5173 |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run ESLint with accessibility checks |
| `npm run format` | Format code with Prettier |
| `npm run format:check` | Check code formatting |
| `npm run test` | Run unit tests with Vitest |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:coverage` | Run unit tests with coverage report |
| `npm run type-coverage` | Check TypeScript type coverage |
| `npm run preview` | Preview production build locally |
| `npm run size` | Check gzip bundle size against `.size-limit.mjs` budgets (run after build) |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run test:e2e:mobile` | Run E2E tests with mobile viewport |
| `npm run test:e2e:ui` | Run E2E tests with Playwright UI |

## Deployment

The [CI workflow](.github/workflows/ci.yml) defines the checks for pushes and pull
requests against `main`.

### Releases and production deployment

After CI passes for a push to `main`, the Deploy workflow builds the app with Vercel
and publishes `vercel-output.tar.gz` in GitHub Releases before deploying to production.
The release tag `build-N` uses the CI run number and points to the tested commit.
Settings displays the same tag. Local builds use the version from `package.json`.
All published build archives are kept.

To deploy a saved build, open **Actions → Deploy → Run workflow**, select `main`,
and enter its GitHub Release tag, for example `build-142`. The workflow deploys
the saved output directly to Vercel. Use the same steps to roll back or reapply a
later release. If a deployment fails after the release is published, rerun the
workflow or select that release manually. A later successful push to `main`
will deploy a new release as usual.

The workflow uses the production environment and its existing `VERCEL_TOKEN`.
Before rolling back across an IndexedDB schema change, check whether the older
app can open the browser's current database. Deploying a saved build leaves
browser data and its schema as they are.

### PWA Installation

The app is installable as a Progressive Web App:

1. Open the app in Safari (iOS) or Chrome (Android/Desktop)
2. Tap the share/menu button
3. Select "Add to Home Screen"

Once installed, the app works offline and launches like a native application.

## Contributing

1. Create a feature branch from `main`
2. Submit a pull request

## License

[GNU Affero General Public License v3.0](LICENSE) or later. If you run a modified version of this app as a network service, you must make its complete source code available to its users.

## Optional cloud data protection

1. Create a Supabase project on the Free plan and run [cloud-backups.sql](supabase/cloud-backups.sql) in its SQL Editor.
2. In [BotFather](https://t.me/BotFather), create a bot for the app and open **Login Widget** and switch to OpenID Connect Login if needed. Add the Supabase callback URL provided by the dashboard (`https://<project-ref>.supabase.co/auth/v1/callback` for the default hosted domain).
3. In Supabase Authentication → Sign In / Providers → Custom Providers, create an [OIDC provider](https://supabase.com/docs/guides/auth/custom-oauth-providers) with identifier `custom:telegram`, issuer `https://oauth.telegram.org`, the BotFather Client ID and Client Secret, and scopes `openid profile`. Enable email-optional sign-in. Keep the Client Secret in Supabase.
4. Set the Supabase Site URL to the app’s production URL. Allow both `?cloud-backup=popup` and `?cloud-backup=1` on the app origin in the Supabase redirect allowlist (for example `https://app.example.com/?cloud-backup=popup`, and the equivalent localhost URLs for development). Allow new identities to sign up via Telegram.
5. Copy `.env.example` to `.env.local` for local development or set the same variables in your deployment. Use the Supabase project URL and its **publishable** key.
6. Open Settings → Data Protection, choose **Connect**, complete Telegram sign-in, then choose **Sync data**. The browser uses a popup when available and the current window in standalone mode or when popups are blocked. On a replacement device, open **Import JSON → From the cloud**, connect the same Telegram account, then select and restore one of the three most recent versions. Restoring replaces that device's local finance data.

Sync is manual and saves up to 5 MB per snapshot. If cloud data has changed since this device's last sync or restore, the app asks the user to restore before uploading again. Local export and import remain available. Supabase administrators can access stored snapshots.

Deleting the cloud account requires typed confirmation. It deletes the Supabase identity and its snapshots and revokes future access to that account. Local data stays on the device. Re-run the SQL file when upgrading an existing deployment to install the new RPCs.
