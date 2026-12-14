export default {
  version: '004_forgot_password_limit',
  name: 'Track employee forgot-password count (max 3) and OTP verification state',
  up: async (conn, { addColumnIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'users',
      'forgot_password_count',
      'ALTER TABLE users ADD COLUMN forgot_password_count INT NOT NULL DEFAULT 0 AFTER is_active'
    );

    await addColumnIfMissing(
      conn,
      'admin_login_otps',
      'verified_at_ms',
      'ALTER TABLE admin_login_otps ADD COLUMN verified_at_ms BIGINT NULL AFTER expires_at_ms'
    );
  },
};
