const db = require("./src/config/db");

async function migrate() {
  try {
    console.log("Migrating 'owners' to user roles...");
    
    // 1. Drop foreign key constraint on buildings.owner_id
    // We first look up the foreign key constraint name
    const [constraints] = await db.query(`
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'buildings'
        AND COLUMN_NAME = 'owner_id'
        AND REFERENCED_TABLE_NAME = 'owners'
    `);
    
    if (constraints.length > 0) {
      const fkName = constraints[0].CONSTRAINT_NAME;
      console.log(`Dropping foreign key ${fkName}...`);
      await db.query(`ALTER TABLE buildings DROP FOREIGN KEY \`${fkName}\``);
    }

    // 2. Add owner_id reference to users table
    // Check if owner_id exists
    const [columns] = await db.query("SHOW COLUMNS FROM buildings LIKE 'owner_id'");
    if (columns.length > 0) {
      console.log("Updating owner_id to reference users(id)...");
      try {
        await db.query("ALTER TABLE buildings ADD FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL");
        console.log("Updated buildings.owner_id foreign key.");
      } catch (e) {
        console.warn("Could not add FK to users:", e.message);
      }
    } else {
      console.log("Adding owner_id to buildings table...");
      await db.query("ALTER TABLE buildings ADD COLUMN owner_id INT AFTER address");
      await db.query("ALTER TABLE buildings ADD FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL");
    }

    // 3. Drop owners table
    console.log("Dropping owners table...");
    await db.query("DROP TABLE IF EXISTS owners");

    // 4. Insert OWNER role
    console.log("Inserting OWNER role...");
    await db.query("INSERT IGNORE INTO roles (name) VALUES ('OWNER')");

    // 5. Update Rental Management & Booking System.sql
    const fs = require('fs');
    const path = require('path');
    const sqlFile = path.join(__dirname, '..', 'Rental Management & Booking System.sql');
    if (fs.existsSync(sqlFile)) {
      let sqlContent = fs.readFileSync(sqlFile, 'utf8');
      
      // Remove owners table definition
      const ownersTableRegex = /CREATE TABLE owners \([\s\S]*?\);\n/g;
      sqlContent = sqlContent.replace(ownersTableRegex, '');
      
      // Fix buildings table foreign key
      sqlContent = sqlContent.replace(
        /FOREIGN KEY \(owner_id\) REFERENCES owners\(id\)/g, 
        'FOREIGN KEY (owner_id) REFERENCES users(id)'
      );
      
      fs.writeFileSync(sqlFile, sqlContent);
      console.log("Updated Rental Management & Booking System.sql");
    }

    console.log("Migration completed.");
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

migrate();
