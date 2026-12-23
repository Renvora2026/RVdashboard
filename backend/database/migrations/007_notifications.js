export default {
  version: '007_notifications',
  name: 'Add persistent notifications table with per-user dedupe keys and read status',
  up: async (conn) => {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        dedupe_key VARCHAR(120) NULL,
        title VARCHAR(180) NOT NULL,
        message TEXT NOT NULL,
        type ENUM('Leave', 'Attendance', 'Task', 'Project', 'Payment', 'System', 'Chat') NOT NULL DEFAULT 'System',
        link VARCHAR(255) NOT NULL DEFAULT '',
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        read_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_notif_user_dedupe (user_id, dedupe_key),
        INDEX idx_notif_user_created (user_id, created_at),
        INDEX idx_notif_user_read (user_id, is_read),
        CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  },
};
