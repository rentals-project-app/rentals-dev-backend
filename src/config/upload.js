const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { Config } = require("./config");

// Ensure directory exists
if (!fs.existsSync(Config.IMAGE_PATH)) {
  fs.mkdirSync(Config.IMAGE_PATH, { recursive: true });
}

// Set up storage engine
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, Config.IMAGE_PATH);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "avatar-" + uniqueSuffix + ext);
  },
});

// Configure upload middleware
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: function (req, file, cb) {
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only images are allowed (JPEG, PNG, WEBP, GIF)"));
    }
  },
});

module.exports = upload;

// Trigger nodemon restart
