const db = require("./src/config/db");

async function createTable() {
  try {
    const sql = `
      CREATE TABLE IF NOT EXISTS utility_costs (
        id INT PRIMARY KEY AUTO_INCREMENT,
        room_id INT NOT NULL,
        month INT NOT NULL,
        year INT NOT NULL,
        water_usage DECIMAL(10, 2) DEFAULT 0,
        water_cost DECIMAL(10, 2) DEFAULT 0,
        electricity_usage DECIMAL(10, 2) DEFAULT 0,
        electricity_cost DECIMAL(10, 2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_room_period (room_id, month, year),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      )
    `;
    await db.query(sql);
    console.log("Table 'utility_costs' created successfully or already exists.");
    process.exit(0);
  } catch (err) {
    console.error("Error creating table:", err);
    process.exit(1);
  }
}

createTable();
