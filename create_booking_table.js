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

  console.log("Creating bookings table...");

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INT PRIMARY KEY AUTO_INCREMENT,
        room_id INT,
        user_id INT,
        guest_name VARCHAR(255),
        guest_email VARCHAR(255),
        guest_phone VARCHAR(50),
        check_in_date DATE,
        check_out_date DATE,
        total_price DECIMAL(10,2),
        guests INT DEFAULT 1,
        status ENUM('pending','confirmed','cancelled','checked_in') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (room_id) REFERENCES rooms(id),
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);
    console.log("Table 'bookings' created or already exists.");
  } catch (err) {
    console.error("Error creating table:", err.message);
  } finally {
    await connection.end();
  }
}

createTable();
