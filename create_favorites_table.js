const db = require('./src/config/db');

async function createFavoritesTable() {
  try {
    console.log("Creating room_favorites table...");
    await db.query(`
      CREATE TABLE IF NOT EXISTS room_favorites (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        room_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_user_room (user_id, room_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log("room_favorites table created successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Error creating favorites table:", error);
    process.exit(1);
  }
}

createFavoritesTable();
