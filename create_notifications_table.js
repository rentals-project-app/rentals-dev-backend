require("dotenv").config();
const mysql = require("mysql2/promise");

async function createTable() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "rental_management_system",
    port: process.env.DB_PORT || 3306
  });

  console.log("Creating notifications table...");

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT PRIMARY KEY AUTO_INCREMENT,
        user_id INT,
        title VARCHAR(255),
        message TEXT,
        type ENUM('info','success','warning','error') DEFAULT 'info',
        is_read BOOLEAN DEFAULT FALSE,
        target_role VARCHAR(100) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log("Table 'notifications' created or already exists.");

    // Add target_role column if missing (for existing tables)
    try {
      await connection.query("ALTER TABLE notifications ADD COLUMN target_role VARCHAR(100) DEFAULT NULL");
      console.log("Added target_role column.");
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') {
        console.log("target_role column already exists.");
      } else {
        console.log("target_role column check:", e.message);
      }
    }
  } catch (err) {
    console.error("Error creating table:", err.message);
  } finally {
    await connection.end();
  }
}

createTable();
