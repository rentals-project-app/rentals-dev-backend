const db = require("./src/config/db");

async function migrate() {
  try {
    // Add water_usage column if it doesn't exist
    const [waterCols] = await db.query("SHOW COLUMNS FROM utility_costs LIKE 'water_usage'");
    if (waterCols.length === 0) {
      await db.query("ALTER TABLE utility_costs ADD COLUMN water_usage DECIMAL(10, 2) DEFAULT 0 AFTER year");
      console.log("Added 'water_usage' column.");
    } else {
      console.log("'water_usage' column already exists.");
    }

    // Add electricity_usage column if it doesn't exist
    const [elecCols] = await db.query("SHOW COLUMNS FROM utility_costs LIKE 'electricity_usage'");
    if (elecCols.length === 0) {
      await db.query("ALTER TABLE utility_costs ADD COLUMN electricity_usage DECIMAL(10, 2) DEFAULT 0 AFTER water_cost");
      console.log("Added 'electricity_usage' column.");
    } else {
      console.log("'electricity_usage' column already exists.");
    }

    console.log("Migration completed successfully.");
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

migrate();
