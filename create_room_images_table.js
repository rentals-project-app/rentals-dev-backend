const db = require("./src/config/db");

async function createRoomImagesTable() {
  try {
    const sql = `
      CREATE TABLE IF NOT EXISTS room_images (
        id INT PRIMARY KEY AUTO_INCREMENT,
        room_id INT NOT NULL,
        image VARCHAR(255) NOT NULL,
        is_primary BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX(room_id),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      )
    `;
    await db.query(sql);
    console.log("Table 'room_images' created successfully or already exists.");
    process.exit(0);
  } catch (err) {
    console.error("Error creating table:", err);
    process.exit(1);
  }
}

createRoomImagesTable();
