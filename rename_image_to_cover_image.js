const db = require("./src/config/db");

async function renameImageToCoverImage() {
  try {
    // Check if column exists before renaming
    const [columns] = await db.query("SHOW COLUMNS FROM rooms LIKE 'image'");
    
    if (columns.length > 0) {
      await db.query("ALTER TABLE rooms CHANGE COLUMN image cover_image VARCHAR(255)");
      console.log("Renamed 'image' to 'cover_image' successfully.");
    } else {
      console.log("Column 'image' not found, it might already be renamed.");
    }
    process.exit(0);
  } catch (err) {
    console.error("Error renaming column:", err);
    process.exit(1);
  }
}

renameImageToCoverImage();
