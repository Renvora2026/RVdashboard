import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { formatNotification, syncReminderNotifications } from '../utils/notifications.js';

const router = express.Router();

// GET saved notifications for the logged-in user (newest first)
router.get('/', authenticate, async (req, res) => {
  try {
    await syncReminderNotifications(req.user);

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const rows = await query(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [req.user.id, limit]
    );

    res.status(200).json(rows.map(formatNotification));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH mark all notifications as read for current user
router.patch('/read-all', authenticate, async (req, res) => {
  try {
    await query(
      'UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PATCH mark a single notification as read
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    const result = await query(
      'UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    const rows = await query('SELECT * FROM notifications WHERE id = ? AND user_id = ? LIMIT 1', [
      req.params.id,
      req.user.id,
    ]);
    res.status(200).json(formatNotification(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE a single notification
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const result = await query('DELETE FROM notifications WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.status(200).json({ message: 'Notification deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
