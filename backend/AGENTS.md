# ShelfShuttle backend working rules

- Implement the ShelfShuttle take-home API with Django REST Framework only; do not modify the sibling frontend.
- The floor is a 5x5 grid, with A1 as a transient transfer point and the other 24 cells as one-pallet storage.
- Roles are `admin`, `auditor`, and `technician`. Enforce every access rule in DRF permission classes.
- Use the documented `/api/` routes and standardized `{"error":{"code":"...","message":"...","fields":{...}}}` error response.
- Load/unload must use the warehouse service layer, atomic transactions, and database uniqueness constraints.
- Keep demo data synthetic and seeding idempotent. Never add default passwords, credentials, or real secrets.
- Support `SQLITE_PATH` for local SQLite and `DATABASE_URL` for hosted relational storage.
- After changes, run the focused Django tests and report only checks actually completed.
