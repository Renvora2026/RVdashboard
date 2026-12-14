export default {
  version: '003_admin_login_otps',
  name: 'Add admin_login_otps table for mandatory 3-step Brevo email OTP login',
  up: async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admin_login_otps (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        otp_hash VARCHAR(64) NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        expires_at_ms BIGINT NOT NULL,
        used_at_ms BIGINT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_admin_otp_user (user_id, expires_at_ms),
        CONSTRAINT fk_admin_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  },
};
