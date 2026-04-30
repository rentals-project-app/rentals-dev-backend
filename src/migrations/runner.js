'use strict';

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'rental_management_system',
  port: Number(process.env.DB_PORT) || 3306,
  multipleStatements: true,
};

const MIGRATIONS_DIR = path.join(__dirname, 'versions');  // versions/ lives next to runner.js

async function ensureMigrationsTable(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id         INT PRIMARY KEY AUTO_INCREMENT,
      filename   VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function getAppliedMigrations(conn) {
  const [rows] = await conn.query('SELECT filename FROM _migrations ORDER BY id ASC');
  return new Set(rows.map((r) => r.filename));
}

async function runMigrations() {
  const conn = await mysql.createConnection(DB_CONFIG);

  try {
    await ensureMigrationsTable(conn);
    const applied = await getAppliedMigrations(conn);

    // Read migration files, sort by filename (timestamp prefix ensures order)
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort();

    let ran = 0;

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`  ⏩  skip  ${file}`);
        continue;
      }

      const migration = require(path.join(MIGRATIONS_DIR, file));

      if (typeof migration.up !== 'function') {
        console.warn(`  ⚠️   ${file} has no "up" export — skipped`);
        continue;
      }

      console.log(`  🚀  run   ${file}`);
      await migration.up(conn);
      await conn.query('INSERT INTO _migrations (filename) VALUES (?)', [file]);
      console.log(`  ✅  done  ${file}`);
      ran++;
    }

    if (ran === 0) {
      console.log('\n✨ All migrations are already up to date.\n');
    } else {
      console.log(`\n✅ ${ran} migration(s) applied successfully.\n`);
    }
  } catch (err) {
    console.error('\n❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

// Run only when called directly: node runner.js
if (require.main === module) {
  runMigrations();
}

module.exports = { runMigrations };
