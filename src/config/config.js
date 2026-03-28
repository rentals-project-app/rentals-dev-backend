const Config = {
  ACESS_TOKEN_KEY: process.env.ACCESS_TOKEN_KEY || "fallback_secret_key_123",
  REFRESH_TOKEN_KEY: process.env.REFRESH_TOKEN_KEY || "fallback_refresh_key_123",
  IMAGE_PATH: process.env.IMAGE_PATH || "C:/xampp/htdocs/rental_images",
};

module.exports = { Config };
