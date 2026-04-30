'use strict';

/** @param {import('mysql2/promise').Connection} conn */
async function up(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS maintenance_requests (
      id          INT PRIMARY KEY AUTO_INCREMENT,
      room_id     INT,
      tenant_id   INT,
      title       VARCHAR(255),
      description TEXT,
      priority    ENUM('low', 'medium', 'high', 'critical') DEFAULT 'low',
      status      ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
      created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (room_id)   REFERENCES rooms(id),
      FOREIGN KEY (tenant_id) REFERENCES users(id)
    )
  `);
}

/** @param {import('mysql2/promise').Connection} conn */
async function down(conn) {
  await conn.query('DROP TABLE IF EXISTS maintenance_requests');
}

module.exports = { up, down };
