# AI usage

OpenAI Codex (this coding agent) assisted with the existing React/Vite implementation and, during this completion pass, reviewed the brief, added the missing backend README, and updated verification documentation. The supplied brief and current code were checked against one another. Local API integration was exercised as recorded in the README; hosted integration was not.

## Work supported

- React/Vite project structure, role-aware navigation, JWT client, warehouse map and load/unload forms.
- Shuttle, dashboard and user administration pages; responsive styles.
- Playwright configuration, API test helpers, role/workflow E2E cases and project documentation.

## Checks and corrections

- Actual commands and their results are recorded in [README.md](README.md). The UI passed strict type checking, lint, production build, and all 11 Playwright E2E scenarios against the local Django API and a fresh SQLite database.
- During implementation, the initial Vite scaffold's server configuration was replaced with `HOST`/`PORT` support and ordered API URL mapping; that was verified by serving on port 5174. Strict checks were extended to the Playwright files, and route-level code splitting removed the initial oversized single bundle warning.
- The first browser run exposed a local setup omission: the Django process had no CORS origin configured, so browser login was blocked even though API requests from the test runner worked. I restarted it with the UI origin, matching `backend/evaluation.json`, and the full suite passed.

## Remaining uncertainty

- Hosted deployment, provider-specific configuration and hosted smoke tests remain unverified. The application requires its API to be running and CORS to allow the UI origin.
- The disposable local passwords used for verification were not committed. No hosted service, hosted credentials, or real deployment values were created.
