import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapSetting } from '../utils/serializers.js';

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

export default router;
