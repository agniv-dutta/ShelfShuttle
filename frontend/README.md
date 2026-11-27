# ShelfShuttle UI

Responsive React 18 + strict TypeScript warehouse UI for the ShelfShuttle take-home. The app expects the API contract in the assessment docs; the backend is a separate project and is not included in this frontend folder.

## Project links

- UI repository: `<<FILL ME: public UI repository URL>>`
- API repository: `<<FILL ME: public API repository URL>>`
- API setup README: `<<FILL ME: API repository README URL>>`
- Hosted UI: `<<FILL ME: HTTPS UI URL>>`
- Hosted API: `<<FILL ME: HTTPS API URL>>`
- Browser login: `<<FILL ME: login URL>>`
- [Design notes](DESIGN.md) · [AI workflow](AI_USAGE.md)

No hosted service has been configured or deployed by this frontend implementation. Complete the deployment checklist below manually after the API is available.

## Runtime and local setup

- React 18.
- Node.js 20.19+ or 22.12+; tested runtime in this workspace: Node 22.20.0.
- API runtime is maintained separately; the take-home recommends Python 3.11 or 3.12.

```powershell
cd frontend
npm install
npx playwright install chromium
$env:VITE_API_BASE_URL = "http://127.0.0.1:8000"
$env:HOST = "127.0.0.1"
$env:PORT = "5173"
npm start
```

In another terminal, from the separate backend repository, create its virtual environment and install dependencies according to that repository's README:

```powershell
python manage.py migrate --noinput
$env:EVAL_ADMIN_USERNAME = "demo_admin"
$env:EVAL_ADMIN_PASSWORD = "<local-disposable-password>"
$env:EVAL_AUDITOR_USERNAME = "demo_auditor"
$env:EVAL_AUDITOR_PASSWORD = "<different-local-disposable-password>"
$env:EVAL_TECHNICIAN_USERNAME = "demo_technician"
$env:EVAL_TECHNICIAN_PASSWORD = "<different-local-disposable-password>"
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

Those values are placeholders, not working credentials. Use only your own disposable local values, supplied to the backend and frontend test process. The frontend does not contain or run database migrations or seeding. An API health check is available at `/health/` when the backend is running.

The separate API's local setup is expected to use `SQLITE_PATH` for SQLite and its `EVAL_ADMIN_*`, `EVAL_AUDITOR_*`, and `EVAL_TECHNICIAN_*` variables to seed the three demo roles. For hosted use, set `DATABASE_URL`, `SECRET_KEY`, `DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS` in the API provider's secret/environment settings. Confirm exact names and behavior in the API repository README; this frontend does not configure or verify them.

### Environment variables

| Variable | Used by | Default / purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | UI build/dev server | Preferred API origin; default `http://127.0.0.1:8000`. |
| `REACT_APP_API_BASE_URL` | Vite config | Second API origin option for evaluator compatibility. |
| `API_BASE_URL` | Vite config and Playwright helpers | API target; defaults to `http://127.0.0.1:8000`. |
| `HOST` | Vite dev server | Bind address; default `0.0.0.0`. |
| `PORT` | Vite dev server | Port; default `5173`. |
| `UI_BASE_URL` | Playwright | UI target; takes precedence over `BASE_URL`. |
| `BASE_URL` | Playwright | Fallback UI target. |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | Full JSON report path; default `playwright-report/results.json`. |
| `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD` | Playwright | Admin test account; no password is supplied by the app. |
| `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD` | Playwright | Auditor test account. |
| `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD` | Playwright | Technician test account. |

Vite maps the unprefixed API variables into its browser bundle. These are configuration values, not secret storage: API URLs are public in a browser build. Never put passwords in a Vite variable or commit real credentials. `.env.example` contains placeholders only. Playwright requires all six `EVAL_*` values and reports missing names instead of using defaults.

In PowerShell, set the six `EVAL_*` variables in the shell that runs `npm test` to disposable values matching users seeded in the API database. Do not copy hosted passwords into the repository.

## Test and build

```powershell
npm run build
npm run lint
npm test
```

`npm test` is a noninteractive Chromium Playwright run. It does not configure `webServer`; the API and UI must already be running. E2E tests use API helpers for JWT login, free-location lookup and best-effort `E2E-` pallet cleanup, while driving the browser UI for workflows. The configured JSON reporter writes the full run and respects `PLAYWRIGHT_JSON_OUTPUT_FILE`.

### Verification record

Run on 2026-11-27 in this workspace:

- `npm install`: completed; npm reported 0 vulnerabilities.
- `npm run lint`: passed (strict TypeScript project check and Oxlint).
- `npm run build`: passed; Vite produced the production bundle without a chunk-size warning.
- `npm test -- --list`: passed test discovery; 11 Chromium tests were listed. This is discovery only, not an E2E execution.
- `npm start` with `HOST=127.0.0.1` and `PORT=5174`, followed by a Chromium smoke script at 375×812: passed for the login screen (document width 375px, no browser page errors); server returned HTTP 200.
- Full `npm test` was not run: the API readiness endpoint was unavailable and none of the six demo-account environment values were supplied. E2E pass/fail results remain unverified; no passing E2E result is claimed.

## UI capabilities and known limitations

- Session-scoped JWT access/refresh token storage, one access-token refresh retry, role-aware navigation and route guards.
- Warehouse grid with location details, three-second polling, load/unload forms, shuttle status, seven-day dashboard, and admin user management.
- Server-side authorization remains authoritative. UI role checks are navigation and usability controls, not security boundaries.
- The UI expects the API response shapes and routes described in [`../docs/IDE_Prompts_Warehouse_Take_Home.md`](../docs/IDE_Prompts_Warehouse_Take_Home.md); incompatibilities in a separately implemented API require integration changes.
- This source has no backend, demo-user seeder, persisted data, automatic browser tests server, hosted URLs, or deployment resources. The current workspace has not been connected to a live API or deployed.
- The dashboard's chart and table depend on the backend dashboard endpoint. Historical data is not generated in the browser.

The expected local demo usernames are `demo_admin`, `demo_auditor`, and `demo_technician`; passwords are supplied by the backend seed environment and are intentionally not listed here.

## Manual deployment checklist (not performed)

1. Publish the backend separately with a persistent database; configure its secret key, allowed hosts, CORS origin, production database and hosted demo-account passwords using the API provider's secret settings. Run migrations and the API seed/setup command. Never use SQLite on ephemeral hosted storage.
2. Deploy this Vite project to a static hosting provider. Configure `VITE_API_BASE_URL` at build time to the public HTTPS API origin, build with `npm ci && npm run build`, and publish `dist/`.
3. Configure the static host's SPA fallback so paths such as `/login`, `/dashboard` and `/users` return `index.html`; allow the UI origin in API CORS settings.
4. Open the hosted login page, test all three roles, verify warehouse polling, load and unload, dashboard, shuttle and admin user-management flows. No hosted account, URL, or credentials are provisioned in this repository.

