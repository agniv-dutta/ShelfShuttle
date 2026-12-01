# ShelfShuttle
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Django REST Framework](https://img.shields.io/badge/Django_REST-API-092E20?logo=django&logoColor=white)](https://www.django-rest-framework.org/) [![Vite](https://img.shields.io/badge/Vite-frontend-646CFF?logo=vite&logoColor=white)](https://vite.dev/) [![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev/)

Responsive warehouse management application for a 5×5 floor, with a React + TypeScript UI and Django REST Framework API. A1 is a transient transfer point; the other 24 cells each store one pallet. Stock operations complete immediately in the app without hardware integration.

## Project links and demo

- UI repository: `<<FILL ME: public UI repository URL>>`
- API repository: `<<FILL ME: public API repository URL>>`
- Hosted UI: `<<FILL ME: HTTPS UI URL>>`
- Hosted API: `<<FILL ME: HTTPS API URL>>`
- Browser login: `<<FILL ME: login URL>>`
- Hosted services are not currently configured or deployed.

Demo usernames: `demo_admin`, `demo_auditor`, and `demo_technician`. Passwords are provided through environment variables and are not stored in this repository.

## Repository layout

```text
ShelfShuttle/
├── README.md                 # Project overview, setup, API, operations, deployment
├── backend/                  # Django REST Framework API
│   ├── config/                # Settings, URL routing, WSGI, error handling
│   └── apps/
│       ├── accounts/          # Roles, authentication, user administration
│       ├── warehouse/         # Locations, pallets, shuttle, movements, stock services
│       └── reports/           # Dashboard aggregation and occupancy snapshots
└── frontend/                 # React, TypeScript, Vite browser application
    ├── src/                   # Pages, components, auth, API client
    ├── tests/e2e/             # Playwright end-to-end tests
    ├── DESIGN.md              # Frontend behavior and design decisions
    └── AI_USAGE.md            # AI assistance and verification notes
```

## Features

- Warehouse map with green free storage, red occupied storage, a distinct A1 transfer point, location details, and three-second refresh polling.
- Admin and technician load/unload flows with client and server validation, clear conflicts, and unload confirmation.
- Read-only shuttle status for all roles.
- Admin/auditor dashboard with current counts, seven-day occupancy history, pallet inspection, and recent movements.
- Admin account management: create accounts, assign auditor/technician roles, reset passwords, activate/deactivate, and remove access.
- JWT authentication and role enforcement in the API; role-aware navigation and route guards in the UI.

## Architecture and data

```text
React pages + React Router + AuthContext
        │ TanStack Query / fetch + JWT
        ▼
Django REST Framework API ─── SQLite locally / PostgreSQL via DATABASE_URL when hosted
        ├── accounts: users with admin, auditor, technician roles
        ├── warehouse: locations, pallets, shuttle, movement events
        └── reports: daily occupancy snapshots and dashboard aggregation
```

Each storage location can hold at most one in-stock pallet. Unloaded pallets remain in the database as history and release their location. Movement events retain load/unload information. Occupancy snapshots store daily counts. The shuttle record stores its identifier, status, and battery percentage.

### Roles

| Capability | Admin | Auditor | Technician |
| --- | --- | --- | --- |
| Map, pallet inspection, shuttle | View | View | View |
| Load and unload stock | Yes | No | Yes |
| Dashboard and movement history | Yes | Yes | No |
| User administration | Yes | No | No |

The API is the security boundary; UI route and navigation checks are usability controls.

### Stock operation decisions

- A1 is not a storage destination. A pallet loaded into a storage cell is considered palletized at the transfer point before the immediate transfer.
- Pallet number and barcode are unique among in-stock pallets and may be reused after unload.
- Pallet number: 1–32 characters from letters, numbers, `_`, and `-`. Barcode: 4–64 of the same characters. Product name: 1–120 characters. Quantity: integer 1–100,000.
- Load/unload service functions use atomic transactions; database constraints protect occupied locations and in-stock identifiers. Conflicts return HTTP 409. SQLite does not provide the same row-lock behavior as PostgreSQL for concurrent operations.
- UI submit buttons disable while an operation is pending. Stale location conflicts refresh the map and provide an explanatory message.

### Dashboard history meaning

The API definition shown with the chart is:

> Each daily value is the end-of-day (23:59) count of occupied storage locations; free = 24 - occupied.
> Today's value is LIVE (computed from the current state) and may change until the day ends.
> Previous 6 days come from stored snapshots. Historical rows are synthetic sample data generated
> by a deterministic seed (fixed random seed) and are not derived from the current pallets.

The seed creates reproducible sample snapshots. `snapshot_occupancy` can upsert a daily snapshot; the dashboard computes today's count live.

### Authentication and sync trade-offs

JWT access and refresh tokens are held in tab-scoped `sessionStorage`; the client retries a failed request once after token refresh. Browser JavaScript can read session storage, so an XSS could expose tokens. A production system could use secure HttpOnly cookies with appropriate CSRF protections. The map polls every three seconds while visible, which is simple and resilient but uses periodic requests; WebSockets or server-sent events would need additional API/hosting support.

## Technology and runtimes

- **UI:** React 18, strict TypeScript, Vite, Mantine, React Router, TanStack Query, Recharts, Playwright.
- **API:** Python 3.11 or 3.12, Django 5.2, Django REST Framework, SimpleJWT.
- **Database:** SQLite for local evaluation; PostgreSQL supported through `DATABASE_URL` for hosted use.
- **Node:** 20.19+ or 22.x (package engine range: `>=20.19.0 <23`).

## Local setup

Open two terminals from the workspace root. Django does not read `.env` automatically; set variables in the shell or use an untracked environment loader. Use disposable local passwords, not hosted credentials.

### API terminal

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:SQLITE_PATH = ".\db.sqlite3"
$env:EVAL_ADMIN_USERNAME = "demo_admin"
$env:EVAL_ADMIN_PASSWORD = "<local-disposable-password>"
$env:EVAL_AUDITOR_USERNAME = "demo_auditor"
$env:EVAL_AUDITOR_PASSWORD = "<different-local-disposable-password>"
$env:EVAL_TECHNICIAN_USERNAME = "demo_technician"
$env:EVAL_TECHNICIAN_PASSWORD = "<different-local-disposable-password>"
python manage.py migrate --noinput
python manage.py seed_demo
$env:CORS_ALLOWED_ORIGINS = "http://127.0.0.1:5173"
python manage.py runserver 127.0.0.1:8000 --noreload
```

`seed_demo` requires all three passwords (12–128 characters, no whitespace), updates the corresponding demo accounts on repeated runs, and adds missing synthetic records without deleting non-demo data. Demo usernames default to the values above. `/health/` is public and reports database connectivity.

### UI terminal

```powershell
cd frontend
npm install
npx playwright install chromium
$env:VITE_API_BASE_URL = "http://127.0.0.1:8000"
$env:HOST = "127.0.0.1"
$env:PORT = "5173"
npm start
```

The evaluator can also supply `REACT_APP_API_BASE_URL` or `API_BASE_URL`; Vite maps them to the browser bundle when `VITE_API_BASE_URL` is unset.

## Environment variables

| Variable | Used by | Purpose/default |
| --- | --- | --- |
| `HOST`, `PORT` | Vite | Dev server bind host and port; defaults `0.0.0.0`, `5173`. |
| `VITE_API_BASE_URL` | Vite/browser | Preferred API origin; default `http://127.0.0.1:8000`. |
| `REACT_APP_API_BASE_URL`, `API_BASE_URL` | Vite/browser | Compatibility fallbacks for the API origin, after `VITE_API_BASE_URL`. |
| `API_BASE_URL` | Playwright helpers | API target; default `http://127.0.0.1:8000`. |
| `UI_BASE_URL`, `BASE_URL` | Playwright | UI test target; `UI_BASE_URL` takes precedence, default `http://127.0.0.1:5173`. |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | Full JSON report path; default `playwright-report/results.json`. |
| `SQLITE_PATH` | Django | SQLite path when `DATABASE_URL` is absent; default `backend/db.sqlite3`. |
| `DATABASE_URL` | Django | Optional hosted relational database URL; takes precedence over SQLite. |
| `SECRET_KEY` | Django | Signing key; set a strong private value when hosted. |
| `DEBUG` | Django | Debug setting; defaults off. |
| `DJANGO_ALLOWED_HOSTS` | Django | Comma-separated allowed hosts; defaults `127.0.0.1,localhost`. |
| `CORS_ALLOWED_ORIGINS` | Django | Comma-separated browser origins, including scheme. |
| `CSRF_TRUSTED_ORIGINS` | Django | Comma-separated trusted origins for hosted operation. |
| `SECURE_SSL_REDIRECT` | Django | Set `1`, `true`, or `yes` to enable HTTPS redirect. Proxy SSL header uses `X-Forwarded-Proto`. |
| `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD` | Seeder/Playwright | Admin demo username/password; username defaults `demo_admin`, password required. |
| `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD` | Seeder/Playwright | Auditor demo username/password; username defaults `demo_auditor`, password required. |
| `EVAL_TECHNICIAN_USERNAME`, `EVAL_TECHNICIAN_PASSWORD` | Seeder/Playwright | Technician demo username/password; username defaults `demo_technician`, password required. |

Vite API URLs are public configuration and must not contain secrets. The Playwright suite requires all six `EVAL_*` values in its environment. Never commit real credentials.

## API routes

All `/api/` routes require JWT authentication except login and refresh. Errors use `{"error":{"code":"...","message":"...","fields":{...}}}`.

| Method | Route | Access |
| --- | --- | --- |
| GET | `/health/` | Public database readiness check |
| POST | `/api/auth/login/`, `/api/auth/refresh/` | Public |
| GET | `/api/auth/me/` | Any active role |
| GET | `/api/warehouse/`, `/api/pallets/`, `/api/pallets/{id}/`, `/api/shuttle/` | Any active role |
| POST | `/api/operations/load/`, `/api/operations/unload/` | Admin, technician |
| GET | `/api/operations/`, `/api/dashboard/` | Admin, auditor |
| GET/POST | `/api/users/` | Admin |
| PATCH/DELETE | `/api/users/{id}/` | Admin |
| POST | `/api/users/{id}/set-password/` | Admin |

Pallet list supports `?search=` across pallet number, barcode, and product. User administration includes last-active-admin safeguards and prevents an admin from deleting/deactivating their own account.

## Tests and verification

Run the backend tests from `backend/`:

```powershell
python manage.py test
```

Run the UI build and lint from `frontend/`:

```powershell
npm run build
npm run lint
```

For Playwright, keep the API and UI running in the two terminals above. Set the same six disposable demo credential variables in the shell running tests, plus the target URLs, then run:

```powershell
cd frontend
$env:API_BASE_URL = "http://127.0.0.1:8000"
$env:UI_BASE_URL = "http://127.0.0.1:5173"
npm test
```

The suite is noninteractive, uses Chromium, does not start a competing server, and writes a full JSON report. It covers load/inspect/unload, validation, duplicate conflicts, role access, user creation/deactivation, cross-session polling, shuttle status, and a 375px mobile flow.

### Recorded results (2026-12-01)

- Backend: `python manage.py test` — **13 passed**.
- UI: `npm run build` — passed; `npm run lint` — passed.
- Playwright: `npm test` — **11 passed, 0 failed, 0 skipped** on Chromium with a fresh SQLite database, local API/UI servers, and disposable local accounts. Scenarios cover stock workflows, validation and conflicts, role restrictions, user administration, polling, shuttle status, and a 375px mobile flow.
- The initial browser run lacked the configured CORS origin; rerunning with `CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173` passed. No hosted credentials were used.

## Deployment and known limitations

No hosting provider or public repository is configured yet. Before hosted use, create persistent PostgreSQL storage, set `DATABASE_URL`, a stable `SECRET_KEY`, `DEBUG=False`, allowed hosts, CORS and CSRF origins, and the three separate hosted demo passwords through the provider's private environment settings. The API `Procfile` runs migrations, seeds users, and starts Gunicorn. The UI builds with `npm ci && npm run build` and publishes `frontend/dist`; configure static-host SPA fallback to serve `index.html` for deep links. Use HTTPS. Do not store SQLite on an ephemeral host filesystem.

Manual post-deploy smoke check: sign in as all three roles, confirm navigation/permissions, load and unload a pallet as technician/admin, verify dashboard history as auditor/admin, and check shuttle status. Free-tier cold starts and provider availability have not been tested here.

Known limitations: stock movement has no physical shuttle/hardware integration; historical rows are synthetic samples; polling is not push-based; SQLite concurrency semantics differ from PostgreSQL; the app is not deployed; hosted URLs and hosted smoke checks remain outstanding. JWT refresh tokens are not persisted as revoked tokens, while inactive accounts are rejected on refresh and authenticated requests.

## AI use

OpenAI Codex assisted with the existing React/Vite implementation and, in this completion pass, reviewed the supplied brief, added the missing backend setup documentation, consolidated the project documentation, and recorded verification. Checks included backend tests, frontend build/lint, the full Playwright run, and code/documentation review. The initial browser test setup omitted CORS; adding the UI origin fixed login and all 11 E2E tests passed. Hosted integration and deployment remain unverified.
