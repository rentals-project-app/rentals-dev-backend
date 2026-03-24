const Config = {
  ACESS_TOKEN_KEY: process.env.ACCESS_TOKEN_KEY || "fallback_secret_key_123",
  REFRESH_TOKEN_KEY: process.env.REFRESH_TOKEN_KEY || "fallback_refresh_key_123",
};

module.exports = { Config };
