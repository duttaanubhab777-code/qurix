import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      NODE_ENV: "test",
      PORT: "5001",
      MONGODB_URI: "mongodb://127.0.0.1:27017/qurix_test",
      JWT_ACCESS_SECRET: "qurix_test_access_secret_key_min_16_chars",
      JWT_REFRESH_SECRET: "qurix_test_refresh_secret_key_min_16_chars",
      CLIENT_URL: "http://localhost:5173",
      APP_DOMAIN: "localhost:5001",
      EMAIL_SENDER_OTP_KEY: "qurix_test_zero_proxy_hmac_secret_key",
      SUPER_ADMIN_EMAILS: "admin@qurix.test",
    },
  },
});
