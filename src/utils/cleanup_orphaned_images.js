const fs = require('fs');
const path = require('path');
const db = require('../config/db');
require('dotenv').config();

const IMAGE_DIR = process.env.IMAGE_PATH || 'C:/xampp/htdocs/rental_images';
const IS_DRY_RUN = process.argv.includes('--dry-run');

const cleanupOrphanedImages = async () => {
  try {
    console.log(`Starting cleanup... ${IS_DRY_RUN ? '(DRY RUN - No files will be deleted)' : ''}`);
    console.log(`Scanning: ${IMAGE_DIR}`);

    if (!fs.existsSync(IMAGE_DIR)) {
      console.error(`Error: Image directory "${IMAGE_DIR}" does not exist.`);
      process.exit(1);
    }

    // 1. Get all filenames from the database
    const [rooms] = await db.query("SELECT cover_image as name FROM rooms WHERE cover_image IS NOT NULL");
    const [roomImages] = await db.query("SELECT image as name FROM room_images WHERE image IS NOT NULL");
    const [users] = await db.query("SELECT avatar_url as name FROM users WHERE avatar_url IS NOT NULL");
    const [profiles] = await db.query("SELECT id_card as name FROM user_profiles WHERE id_card IS NOT NULL");

    // Flatten into a unique Set for fast lookup
    const activeFilenames = new Set([
      ...rooms.map(r => r.name),
      ...roomImages.map(ri => ri.name),
      ...users.map(u => u.name),
      ...profiles.map(p => p.name)
    ]);

    console.log(`Found ${activeFilenames.size} active files referenced in the database.`);

    // 2. Scan the filesystem
    const diskFiles = fs.readdirSync(IMAGE_DIR);
    console.log(`Found ${diskFiles.length} files currently on disk.`);

    let orphanedCount = 0;
    let deletedCount = 0;
    let totalFreedSpace = 0;

    for (const file of diskFiles) {
      if (!activeFilenames.has(file)) {
        const filePath = path.join(IMAGE_DIR, file);
        const stats = fs.statSync(filePath);
        
        // Skip directories
        if (stats.isDirectory()) continue;

        orphanedCount++;
        totalFreedSpace += stats.size;

        if (IS_DRY_RUN) {
          console.log(`[ORPHANED] ${file} (${(stats.size / 1024).toFixed(2)} KB)`);
        } else {
          try {
            fs.unlinkSync(filePath);
            deletedCount++;
            console.log(`[DELETED] ${file}`);
          } catch (err) {
            console.error(`Error deleting ${file}:`, err.message);
          }
        }
      }
    }

    console.log('\n--- Cleanup Summary ---');
    console.log(`Orphaned files identified: ${orphanedCount}`);
    if (!IS_DRY_RUN) {
      console.log(`Files physically deleted: ${deletedCount}`);
    }
    console.log(`Estimated space to be freed: ${(totalFreedSpace / 1024 / 1024).toFixed(2)} MB`);
    console.log('------------------------\n');

    process.exit(0);
  } catch (err) {
    console.error('Cleanup failed:', err.message);
    process.exit(1);
  }
};

if (require.main === module) {
  cleanupOrphanedImages();
}
