import fs from 'fs';
import path from 'path';
import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapSetting } from '../utils/serializers.js';
import {
  getAvatarUploadDir,
  getChatUploadDir,
  getDirectoryStats,
} from '../utils/avatarStorage.js';

const router = express.Router();

const ensureSettingsRow = async () => {
  let rows = await query('SELECT * FROM settings ORDER BY id ASC LIMIT 1');
  if (!rows.length) {
    const defaultEmail = (process.env.DEFAULT_ADMIN_EMAIL || '').trim().toLowerCase();
    const defaultName = (process.env.DEFAULT_ADMIN_NAME || 'Admin User').trim();
    await query(
      `INSERT INTO settings (notifications_enabled, email_alerts, two_factor_auth, dark_mode, account_name, account_email)
       VALUES (1, 1, 0, 0, ?, ?)`,
      [defaultName, defaultEmail]
    );
    rows = await query('SELECT * FROM settings ORDER BY id ASC LIMIT 1');
  }
  return rows[0];
};

// GET settings (Admin only)
router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const row = await ensureSettingsRow();
    res.status(200).json(mapSetting(row));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT update settings (Admin only)
router.put('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const current = await ensureSettingsRow();
    const {
      notificationsEnabled,
      emailAlerts,
      twoFactorAuth,
      darkMode,
      accountName,
      accountEmail,
    } = req.body;

    await query(
      `UPDATE settings
       SET notifications_enabled = ?, email_alerts = ?, two_factor_auth = ?,
           dark_mode = ?, account_name = ?, account_email = ?
       WHERE id = ?`,
      [
        notificationsEnabled !== undefined
          ? notificationsEnabled
            ? 1
            : 0
          : current.notifications_enabled,
        emailAlerts !== undefined ? (emailAlerts ? 1 : 0) : current.email_alerts,
        twoFactorAuth !== undefined ? (twoFactorAuth ? 1 : 0) : current.two_factor_auth,
        darkMode !== undefined ? (darkMode ? 1 : 0) : current.dark_mode,
        accountName !== undefined ? accountName.trim() : current.account_name,
        accountEmail !== undefined ? accountEmail.trim().toLowerCase() : current.account_email,
        current.id,
      ]
    );

    const updated = await query('SELECT * FROM settings WHERE id = ? LIMIT 1', [current.id]);
    res.status(200).json(mapSetting(updated[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/settings/storage — View Hostinger UPLOAD_DIR & avatar storage usage (Admin only)
router.get('/storage', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const chat = getDirectoryStats(getChatUploadDir());
    const avatars = getDirectoryStats(getAvatarUploadDir());
    res.status(200).json({
      chat,
      avatars,
      totalBytes: chat.totalBytes + avatars.totalBytes,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/settings/storage/cleanup-orphans — Remove unreferenced files from UPLOAD_DIR & avatars (Admin only)
router.post('/storage/cleanup-orphans', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const chatDir = getChatUploadDir();
    const avatarDir = getAvatarUploadDir();

    const msgRows = await query(
      "SELECT attachment_path FROM messages WHERE attachment_path IS NOT NULL AND attachment_path <> ''"
    );
    const activeChatFiles = new Set(msgRows.map((r) => path.basename(r.attachment_path)));

    const userRows = await query(
      "SELECT avatar_url, avatar_public_id FROM users WHERE avatar_url <> '' OR avatar_public_id <> ''"
    );
    const activeAvatarFiles = new Set();
    for (const u of userRows) {
      if (u.avatar_public_id) activeAvatarFiles.add(path.basename(u.avatar_public_id));
      if (u.avatar_url) activeAvatarFiles.add(path.basename(u.avatar_url));
    }

    const cleanDir = (dirPath, keepSet) => {
      let deletedCount = 0;
      let freedBytes = 0;
      if (!fs.existsSync(dirPath)) return { deletedCount, freedBytes };
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        if (!entry.isFile() || keepSet.has(entry.name)) continue;
        const full = path.join(dirPath, entry.name);
        try {
          const size = fs.statSync(full).size;
          fs.unlinkSync(full);
          deletedCount += 1;
          freedBytes += size;
        } catch {
          // Ignore file locked or missing
        }
      }
      return { deletedCount, freedBytes };
    };

    const chatCleaned = cleanDir(chatDir, activeChatFiles);
    const avatarsCleaned = cleanDir(avatarDir, activeAvatarFiles);

    res.status(200).json({
      deletedFiles: chatCleaned.deletedCount + avatarsCleaned.deletedCount,
      freedBytes: chatCleaned.freedBytes + avatarsCleaned.freedBytes,
      chat: getDirectoryStats(chatDir),
      avatars: getDirectoryStats(avatarDir),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
