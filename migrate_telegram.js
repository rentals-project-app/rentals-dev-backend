require("dotenv").config();
const mysql = require("mysql2/promise");

async function migrate() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "rental_management_system",
    port: process.env.DB_PORT || 3306
  });

  console.log("Adding Telegram columns to users table...");

  try {
    // Check if columns exist, if not add them
    await connection.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS 
      telegram_chat_id VARCHAR(50)
    `);
    console.log("✓ Added telegram_chat_id column");
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') {
      console.log("telegram_chat_id column already exists or error:", err.message);
    }
  }

  try {
    await connection.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS 
      telegram_username VARCHAR(255)
    `);
    console.log("✓ Added telegram_username column");
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') {
      console.log("telegram_username column already exists or error:", err.message);
    }
  }

  try {
    await connection.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS 
      notify_via_telegram BOOLEAN DEFAULT false
    `);
    console.log("✓ Added notify_via_telegram column");
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') {
      console.log("notify_via_telegram column already exists or error:", err.message);
    }
  }

  try {
    await connection.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS 
      telegram_verified BOOLEAN DEFAULT false
    `);
    console.log("✓ Added telegram_verified column");
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') {
      console.log("telegram_verified column already exists or error:", err.message);
    }
  }

  console.log("Migration completed successfully!");
  await connection.end();
}

migrate().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});
