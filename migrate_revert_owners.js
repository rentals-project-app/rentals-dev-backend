const db = require('./src/config/db');

async function run() {
  try {
    const [rows] = await db.query(`
      SELECT CONSTRAINT_NAME 
      FROM information_schema.KEY_COLUMN_USAGE 
      WHERE TABLE_NAME = 'buildings' AND COLUMN_NAME = 'owner_id' AND REFERENCED_TABLE_NAME = 'users'
    `);
    
    console.log("Found Constraints:", rows);
    
    for (const row of rows) {
      console.log("Dropping constraint: " + row.CONSTRAINT_NAME);
      await db.query(`ALTER TABLE buildings DROP FOREIGN KEY ${row.CONSTRAINT_NAME}`);
    }

    console.log("Dropping owners table if exist");
    await db.query("DROP TABLE IF EXISTS owners");
    
    console.log("Creating new owners table...");
    await db.query(`
      CREATE TABLE owners (
        id INT PRIMARY KEY AUTO_INCREMENT,
        company_name VARCHAR(255) NULL,
        contact_name VARCHAR(255) NOT NULL,
        phone VARCHAR(50),
        email VARCHAR(255),
        address TEXT,
        bank_name VARCHAR(100),
        bank_account_number VARCHAR(100),
        bank_account_name VARCHAR(255),
        status ENUM('active', 'inactive') DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8
    `);

    try {
      await db.query(`ALTER TABLE buildings ADD CONSTRAINT fk_building_owner FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL`);
      console.log("Added foreign key");
    } catch(e) {
      console.log("FK warning:", e.message);
    }
    
    console.log("Done");
  } catch(e) {
    console.log(e);
  }
  process.exit();
}
run();
