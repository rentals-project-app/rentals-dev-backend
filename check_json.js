const mysql = require('mysql2/promise');
require('dotenv').config();

async function check() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "rental_management_system",
    port: process.env.DB_PORT || 3306
  });

  const [rows] = await connection.query(`
    SELECT r.id, (
      SELECT GROUP_CONCAT(JSON_OBJECT('name', u.name, 'avatar_url', u.avatar_url)) 
      FROM user_roles ur 
      JOIN users u ON ur.user_id = u.id 
      WHERE ur.role_id = r.id
    ) as users_json
    FROM roles r
    WHERE EXISTS (SELECT 1 FROM user_roles WHERE role_id = r.id)
    LIMIT 1
  `);

  if (rows.length > 0) {
    const uj = rows[0].users_json;
    console.log("RAW JSON:", uj);
    try {
      const parsed = JSON.parse("[" + uj + "]");
      console.log("JSON IS VALID. Parsed users count:", parsed.length);
    } catch (e) {
      console.error("JSON IS INVALID:", e.message);
    }
  } else {
    console.log("No roles with users found to check.");
  }

  await connection.end();
}

check().catch(console.error);
