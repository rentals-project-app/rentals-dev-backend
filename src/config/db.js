const mysql = require("mysql2/promise");

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "rental_management_system",
  port: process.env.DB_PORT || 3306,
  namedPlaceholders: true,
});

// Test the database connection upon initialization
db.getConnection()
  .then((connection) => {
    console.log("Database connected successfully!");
    connection.release();
  })
  .catch((error) => {
    console.error("Database connection failed: ❌", error);
  });

module.exports = db;