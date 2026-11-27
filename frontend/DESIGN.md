# ShelfShuttle frontend design

## Scope and architecture

This folder is the browser client only; the Django API/database are a separate project. `src/api/client.ts` owns the API origin, JSON requests and JWT retry. `AuthContext` holds the current user and session tokens; TanStack Query fetches and refreshes server state; pages render the warehouse, shuttle, dashboard and user administration. React Router protects UI routes. Mantine provides accessible modal behavior and Recharts draws the occupancy chart.

```text
Browser
  React Router + role-aware shell
  Page components ── TanStack Query ── api/client.ts ── HTTP/JWT ── Django API
  AuthContext ── sessionStorage (tab-scoped access + refresh tokens)
```

The UI expects these backend routes: `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/me/`, `/api/warehouse/`, `/api/pallets/`, `/api/operations/load/`, `/api/operations/unload/`, `/api/shuttle/`, `/api/dashboard/` and `/api/users/`. `GET /health/` is used as an API readiness check outside the app. The backend implementation is not part of this frontend task, so server behavior, persistence, transaction isolation and role enforcement have not been independently verified here.

The expected API data relationships are: each storage `Location` has at most one current in-stock `Pallet`; unloaded pallets are retained as history and release their location; `MovementEvent` records load/unload history against a pallet, location and user; daily occupancy snapshots hold counts rather than references to a live pallet; and a single shuttle record supplies its displayed status. These are contract expectations, not frontend-owned models.

## Permissions

| Capability | Admin UI | Auditor UI | Technician UI | Required API enforcement |
| --- | --- | --- | --- | --- |
| Map, pallet detail, shuttle | View | View | View | Any active authenticated user |
| Load and unload | Available | Hidden | Available | Admin and technician |
| Dashboard and movement inspection | Available | Available | Restricted | Admin and auditor |
| User administration | Available | Restricted | Restricted | Admin only |

Protected routes display a 403 page for logged-in users without the needed role; the sidebar hides disallowed links. These controls are not security controls. The API must enforce every permission itself, and the UI presents API 401/403 errors rather than granting access.

## Map and stock workflows

The map renders the API's 25 cells as a five-by-five grid. A1 is a separate blue transfer point; storage cells use both state text and green/red color. Selecting a cell opens details. The warehouse query polls every three seconds while the document is visible and refetches on focus/reconnect. This is intentionally simpler than a WebSocket service: it adds regular requests and changes may take up to one poll interval to appear.

Loading is available to admin/technician roles. The form trims values, validates pallet number (1–32 `[A-Za-z0-9_-]`), barcode (4–64 same character set), product name (1–120 characters), integer quantity (1–100,000), and requires a selected free storage location. Client validation improves feedback but is not a substitute for API validation. Submit buttons disable while a request is pending. API field errors map to form fields; conflicts trigger a map refresh. Unloading requires confirmation, explaining that the pallet returns to A1 and exits current stock. API conflicts trigger a refresh.

The API is expected to enforce that A1 cannot be a storage destination, a location holds at most one pallet, active pallet number/barcode values are unique, and race conditions are handled transactionally (for example with an atomic operation, a row lock such as `select_for_update`, and database uniqueness constraints). Pallet numbers/barcodes may be reused after unload when uniqueness is scoped to current stock. The client cannot provide race safety and does not make those claims about the external server.

The admin screen supports creating auditor/technician users, changing their role, deactivating/reactivating access, resetting passwords and deleting users. The backend remains responsible for password validation and safeguards such as last-admin protection.

## Dashboard and history

The dashboard displays current API counts, occupancy percentage, the API's seven-day history, in-stock pallet information with search/sorting, and recent movement events. The chart uses stacked occupied/free values from the API.

The historical definition expected from the API is:

> Each daily value is the end-of-day (23:59) count of occupied storage locations; free = 24 - occupied.  
> Today's value is LIVE (computed from the current state) and may change until the day ends.  
> Previous 6 days come from stored snapshots. Historical sample data is synthetic sample data generated  
> by a deterministic seed (fixed random seed) and are not derived from the current pallets.

The endpoint's `definitions` text is shown below the chart. The client does not calculate historical snapshots or assume sample values correspond to present stock.

## Authentication and failure handling

Login stores access token, refresh token and basic user data in `sessionStorage` (not `localStorage`), so session state is isolated to the current tab and is cleared when that tab's session ends. Browser storage remains readable by same-origin JavaScript; an XSS could expose the tokens. A failed API request with 401 attempts one refresh and retries once; a remaining 401 clears the session. A 403 is surfaced and route checks remain for navigation. Network/API query failures show a retryable page or a non-blocking offline indication.

## Responsive behavior and accessibility

The desktop shell has a left navigation rail; a burger menu replaces it on narrow screens. The warehouse grid uses CSS grid and square-ish cells, fits a 375px viewport, retains visible keyboard focus, and exposes state in accessible button labels. Tables scroll within their own content card on mobile. Colors are paired with text labels.

## Trade-offs and deferred work

- No client-side mock data or fallback mode is provided: the UI requires a functioning API.
- JWTs in session storage are a straightforward take-home choice; a production system could prefer secure HttpOnly cookies and stronger CSRF/XSS controls.
- Polling is straightforward and resilient but not instantaneous; WebSockets or server-sent events would require API and hosting support.
- No API schema generation, offline editing, hardware/shuttle controls, deployment, or hosted smoke tests are included.
- API integration, API-side race safety, persistent storage, admin safeguards and audit history must be confirmed in the separate backend repository.
