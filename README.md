# ShelfShuttle API

Django REST Framework API for the ShelfShuttle warehouse exercise. Python 3.11 or 3.12 is supported. Warehouse stock and event history are persisted in SQLite locally; deployments can use PostgreSQL through `DATABASE_URL`.

## Local setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set a unique `SECRET_KEY` and six disposable `EVAL_*` values in your untracked environment file or shell. The seed command intentionally has no password defaults. Django does not read `.env` files automatically; export the values in PowerShell before running commands:

```powershell
$env:SECRET_KEY = "your-local-random-secret"
$env:SQLITE_PATH = ".\db.sqlite3"
$env:EVAL_ADMIN_PASSWORD = "<disposable-admin-password>"
$env:EVAL_AUDITOR_PASSWORD = "<disposable-auditor-password>"
$env:EVAL_TECHNICIAN_PASSWORD = "<disposable-technician-password>"
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

Optional username variables are `EVAL_ADMIN_USERNAME`, `EVAL_AUDITOR_USERNAME`, and `EVAL_TECHNICIAN_USERNAME`; they default to `demo_admin`, `demo_auditor`, and `demo_technician`. Never put hosted demo passwords in source control or documentation. Seed passwords must be 12-128 characters with no whitespace. Re-running seed updates those demo users' roles/passwords, adds missing demo records, and leaves unrelated user and warehouse records intact.

## Configuration

| Variable | Purpose |
| --- | --- |
| `SECRET_KEY` | Django signing key. If omitted, a random process-local key is generated; tokens will not survive process restarts. Set a persistent unique key for hosted use. |
| `DEBUG` | Enables Django debug mode when `true`, `1`, or `yes`; default `false`. |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hostnames; defaults to `127.0.0.1,localhost`. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated UI origins, including scheme. |
| `CSRF_TRUSTED_ORIGINS` | Comma-separated trusted origins for hosted deployments. |
| `SQLITE_PATH` | SQLite file path; defaults to `./db.sqlite3`. Ignored when `DATABASE_URL` is set. |
| `DATABASE_URL` | Optional PostgreSQL URL for hosted deployments. Use persistent hosted storage; ephemeral container disks are not durable. |
| `EVAL_ADMIN_USERNAME` / `EVAL_ADMIN_PASSWORD` | Hosted/local evaluation admin account. |
| `EVAL_AUDITOR_USERNAME` / `EVAL_AUDITOR_PASSWORD` | Hosted/local evaluation auditor account. |
| `EVAL_TECHNICIAN_USERNAME` / `EVAL_TECHNICIAN_PASSWORD` | Hosted/local evaluation technician account. |
| `SECURE_SSL_REDIRECT` | Enable HTTPS redirects behind a correctly configured proxy when set to `true`. |

`evaluation.json` runs `seed_demo` after dependency installation and database migrations. It assumes the evaluator supplies the `EVAL_*_PASSWORD` variables. `/health/` is public and checks database connectivity.

## API

All API routes return JSON. Errors use `{"error":{"code":"SNAKE_CASE","message":"...","fields":{...}}}`. Access tokens use Bearer authentication; inactive accounts are rejected on authenticated requests and token refresh.

| Method | Route | Access |
| --- | --- | --- |
| GET | `/health/` | Public |
| POST | `/api/auth/login/` | Public; returns access, refresh, and user |
| POST | `/api/auth/refresh/` | Public |
| GET | `/api/auth/me/` | Any active role |
| GET | `/api/warehouse/` | Any active role |
| GET | `/api/pallets/?search=` | Any active role |
| GET | `/api/pallets/{id}/` | Any active role |
| POST | `/api/operations/load/` | Admin or technician |
| POST | `/api/operations/unload/` | Admin or technician |
| GET | `/api/operations/` | Admin or auditor |
| GET | `/api/shuttle/` | Any active role |
| GET | `/api/dashboard/` | Admin or auditor |
| GET/POST | `/api/users/` | Admin |
| PATCH/DELETE | `/api/users/{id}/` | Admin |
| POST | `/api/users/{id}/set-password/` | Admin |

Load requires `pallet_number`, `barcode`, `product_name`, `quantity`, and `location`; unload requires `location`. Pallet numbers/barcodes are unique only while in stock, so unloaded identifiers may be reused. A1 is not a storage destination. Database constraints protect occupied slots and active pallet identifiers; each operation and movement event is written atomically.

## History, commands, and tests

The dashboard's daily occupancy values are end-of-day values; today's count is live, while the preceding six dates are stored snapshots. `seed_demo` uses deterministic synthetic records for those dates; they are illustrative and are not derived from current pallets. `snapshot_occupancy` upserts the current date and is suitable for a daily scheduler.

```powershell
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py snapshot_occupancy
python manage.py test
```

Run the API locally with `python manage.py runserver 127.0.0.1:<port> --noreload`. The hosted `Procfile` uses Gunicorn and exposes a release command for migrations/seeding. SQLite is intended for local evaluation. PostgreSQL uses the same Django models, but must be configured with a persistent database URL and deployment environment values. This repository does not include provider-specific provisioning.

## Known limitations

Warehouse transfers complete immediately; no physical shuttle control or movement animation is implemented. Historical sample values are synthetic. SQLite does not provide effective row-level `SELECT FOR UPDATE` locking; conditional unique constraints prevent duplicate occupied slots, while hosted PostgreSQL provides stronger row-lock concurrency semantics. The API does not provide refresh-token revocation storage; deactivated users are nevertheless blocked from refresh and subsequent API access.
