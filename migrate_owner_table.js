const db = require("./src/config/db");

async function migrate() {
  try {
    console.log("Creating owners table...");
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS owners (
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
      )
    `;
    await db.query(createTableSql);
    console.log("Table 'owners' created successfully or already exists.");

    console.log("Checking if owner_id exists in buildings table...");
    try {
      const [columns] = await db.query("SHOW COLUMNS FROM buildings LIKE 'owner_id'");
      if (columns.length === 0) {
        console.log("Adding owner_id to buildings table...");
        await db.query("ALTER TABLE buildings ADD COLUMN owner_id INT AFTER address");
        await db.query("ALTER TABLE buildings ADD FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL");
        console.log("Successfully added owner_id to buildings table.");
      } else {
        console.log("owner_id already exists in buildings table.");
      }
    } catch (err) {
      console.warn("Could not alter buildings table (it might already have the foreign key):", err.message);
    }

    // Update Rental Management & Booking System.sql as well using fs
    const fs = require('fs');
    const path = require('path');
    const sqlFile = path.join(__dirname, '..', 'Rental Management & Booking System.sql');
    if (fs.existsSync(sqlFile)) {
      let sqlContent = fs.readFileSync(sqlFile, 'utf8');
      if (!sqlContent.includes('CREATE TABLE owners')) {
        const ownerSql = `
CREATE TABLE owners (
  id INT PRIMARY KEY AUTO_INCREMENT,
  company_name VARCHAR(255),
  contact_name VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  email VARCHAR(255),
  address TEXT,
  bank_name VARCHAR(100),
  bank_account_number VARCHAR(100),
  bank_account_name VARCHAR(255),
  status ENUM('active','inactive') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
`;
        // Insert ownerSql before buildings
        sqlContent = sqlContent.replace('CREATE TABLE buildings (', ownerSql + '\nCREATE TABLE buildings (');
        
        // Add owner_id to buildings
        if (!sqlContent.includes('owner_id INT')) {
          sqlContent = sqlContent.replace('manager_id INT,', 'owner_id INT,\n  manager_id INT,\n  FOREIGN KEY (owner_id) REFERENCES owners(id),');
        }
        
        fs.writeFileSync(sqlFile, sqlContent);
        console.log("Updated Rental Management & Booking System.sql");
      }
    }

    console.log("Migration completed.");
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

migrate();
