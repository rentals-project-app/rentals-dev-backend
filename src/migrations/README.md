# Database Migrations

This folder manages all database schema changes using raw SQL via `mysql2`.

## Folder structure

```
src/migrate/
├── runner.js          ← migration engine (run this)
├── README.md
└── versions/          ← one file per migration, sorted by filename
    ├── 20240101_001_create_maintenance_requests.js
    ├── 20240101_002_create_trackings.js
    └── YYYYMMDD_NNN_description.js   ← add new ones here
```

## How to run

```bash
# From the rentals-api root:
npm run migrate
```

Or directly:

```bash
node src/migrate/runner.js
```

## How to create a new migration

1. Add a new file inside `versions/` using the naming convention:

   ```
   YYYYMMDD_NNN_short_description.js
   ```

   Example: `20260430_003_add_column_to_rooms.js`

2. Export `up` (and optionally `down`):

   ```js
   'use strict';

   async function up(conn) {
     await conn.query(`ALTER TABLE rooms ADD COLUMN floor INT DEFAULT 1`);
   }

   async function down(conn) {
     await conn.query(`ALTER TABLE rooms DROP COLUMN floor`);
   }

   module.exports = { up, down };
   ```

3. Run `npm run migrate` — the runner will only apply files not yet recorded in the `_migrations` table.

## Notes

- The runner creates a `_migrations` table automatically on first run.
- Migrations run **in filename order** (alphabetical = chronological thanks to the date prefix).
- Never rename or delete a migration file that has already been applied to production.
