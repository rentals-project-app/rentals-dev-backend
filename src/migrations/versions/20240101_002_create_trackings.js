'use strict';

/** @param {import('mysql2/promise').Connection} conn */
async function up(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS trackings (
      id         INT PRIMARY KEY AUTO_INCREMENT,
      booking_id INT,
      status     VARCHAR(255),
      notes      TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
    )
  `);
}

/** @param {import('mysql2/promise').Connection} conn */
async function down(conn) {
  await conn.query('DROP TABLE IF EXISTS trackings');
}

module.exports = { up, down };
