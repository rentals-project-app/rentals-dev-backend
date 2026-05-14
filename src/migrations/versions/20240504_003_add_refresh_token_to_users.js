'use strict';

/** @param {import('mysql2/promise').Connection} conn */
async function up(conn) {
  await conn.query(`
    ALTER TABLE users ADD COLUMN refresh_token TEXT NULL AFTER password;
  `);
}

/** @param {import('mysql2/promise').Connection} conn */
async function down(conn) {
  await conn.query(`
    ALTER TABLE users DROP COLUMN refresh_token;
  `);
}

module.exports = { up, down };
