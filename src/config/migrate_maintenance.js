const mysql = require('mysql2/promise');
require('dotenv').config();

async function setup() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'rentals_db'
  });

  try {
    console.log('Creating maintenance_requests table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS maintenance_requests (
        id INT PRIMARY KEY AUTO_INCREMENT,
        room_id INT,
        tenant_id INT,
        title VARCHAR(255),
        description TEXT,
        priority ENUM('low', 'medium', 'high', 'critical') DEFAULT 'low',
        status ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (room_id) REFERENCES rooms(id),
        FOREIGN KEY (tenant_id) REFERENCES users(id)
      )
    `);
    console.log('Table maintenance_requests created successfully!');
  } catch (err) {
    console.error('Error creating table:', err.message);
  } finally {
    await connection.end();
  }
}

setup();
