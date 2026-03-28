require("dotenv").config();
const mysql = require("mysql2/promise");

async function setup() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "rental_management_system",
    port: process.env.DB_PORT || 3306
  });

  console.log("Setting up database schema...");

  await connection.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS user_roles (
      user_id INT NOT NULL,
      role_id INT NOT NULL,
      PRIMARY KEY (user_id, role_id)
    )
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL UNIQUE,
      address TEXT,
      id_card VARCHAR(50),
      emergency_contact VARCHAR(50),
      gender ENUM('male', 'female', 'other') DEFAULT 'other',
      date_of_birth DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const [roles] = await connection.query("SELECT id FROM roles LIMIT 1");
  if (roles.length === 0) {
    console.log("Inserting default roles...");
    await connection.query("INSERT INTO roles (name) VALUES ('ADMIN'), ('MANAGER'), ('SALES'), ('TENANT')");
  }

  console.log("Database setup complete.");
  await connection.end();
}

setup().catch(err => {
  console.error("Setup failed:", err);
  process.exit(1);
});
