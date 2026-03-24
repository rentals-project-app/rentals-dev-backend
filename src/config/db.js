const mysql = require("mysql2/promise");

const db = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "",
  database: "rental_management_system",
  port: 3306,
  namedPlaceholders: true,
});

// Test the database connection upon initialization
db.getConnection()
  .then((connection) => {
    console.log("Database connected successfully!");
    connection.release();
  })
  .catch((error) => {
    console.error("Database connection failed: ❌", error.message);
  });

module.exports = db;