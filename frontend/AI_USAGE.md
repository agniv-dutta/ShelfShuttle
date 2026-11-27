# AI usage

GitHub Copilot (this coding agent) was used to scaffold and implement this frontend, its UI flows, Playwright suite, and documentation. The implementation and supplied brief/docs were reviewed during the work. The app has not been connected to a running API in this workspace; test and build claims are limited to commands actually run and recorded in the README.

## Work supported

- React/Vite project structure, role-aware navigation, JWT client, warehouse map and load/unload forms.
- Shuttle, dashboard and user administration pages; responsive styles.
- Playwright configuration, API test helpers, role/workflow E2E cases and project documentation.

## Checks and corrections

- Actual commands and their results are recorded in [README.md](README.md). The React source and Playwright test files were type-checked; the live API integration was not run.
- During implementation, the initial Vite scaffold's server configuration was replaced with `HOST`/`PORT` support and ordered API URL mapping; that was verified by serving on port 5174. Strict checks were extended to the Playwright files, and route-level code splitting removed the initial oversized single bundle warning.
- Human review of API compatibility and role enforcement: `<<FILL ME>>`.

## Remaining uncertainty

- `<<FILL ME: record any incomplete test run, API behavior you have not verified, or deployment limitation after your own review>>`.
- No backend code, hosted service, user credentials or real deployment values were created or changed by this frontend task.
