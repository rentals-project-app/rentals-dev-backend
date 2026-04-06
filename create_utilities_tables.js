const db = require("./src/config/db");

async function createTables() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS utility_rates (
        id INT PRIMARY KEY AUTO_INCREMENT,
        type ENUM('water','electricity') NOT NULL,
        price_per_unit DECIMAL(10,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_type (type)
      )
    `);
    console.log("Table 'utility_rates' created.");

    await db.query(`
      CREATE TABLE IF NOT EXISTS utilities (
        id INT PRIMARY KEY AUTO_INCREMENT,
        room_id INT NOT NULL,
        month INT NOT NULL,
        year INT NOT NULL,
        water_previous DECIMAL(10,2) DEFAULT 0,
        water_current DECIMAL(10,2) DEFAULT 0,
        electricity_previous DECIMAL(10,2) DEFAULT 0,
        electricity_current DECIMAL(10,2) DEFAULT 0,
        water_total DECIMAL(10,2) DEFAULT 0,
        electricity_total DECIMAL(10,2) DEFAULT 0,
        total_amount DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_room_period (room_id, month, year),
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
      )
    `);
    console.log("Table 'utilities' created.");

    // Seed default rates if empty
    const [rows] = await db.query("SELECT COUNT(*) as cnt FROM utility_rates");
    if (rows[0].cnt === 0) {
      await db.query("INSERT INTO utility_rates (type, price_per_unit) VALUES ('water', 0.50), ('electricity', 0.25)");
      console.log("Default utility rates seeded.");
    } else {
      console.log("Utility rates already exist:", (await db.query("SELECT * FROM utility_rates"))[0]);
    }

    console.log("Migration completed.");
    process.exit(0);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}

createTables();
