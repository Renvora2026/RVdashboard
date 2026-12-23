import { query } from '../config/db.js';

const INDIA_TIMEZONE = 'Asia/Kolkata';

const VALID_TYPES = ['Leave', 'Attendance', 'Task', 'Project', 'Payment', 'System', 'Chat'];

export const getIndiaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

const formatNotificationTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
};

export const formatNotification = (row) => ({
  _id: String(row.id),
  id: row.id,
  title: row.title,
  message: row.message,
  type: row.type || 'System',
  link: row.link || '',
  read: Boolean(row.is_read),
  readAt: row.read_at || null,
  createdAt: row.created_at,
  time: formatNotificationTime(row.created_at),
});

export const createNotification = async ({
  userId,
  title,
  message,
  type = 'System',
  link = '',
  dedupeKey = null,
  io = null,
}) => {
  if (!userId || !title || !message) return null;
  const safeType = VALID_TYPES.includes(type) ? type : 'System';

  try {
    const sql = dedupeKey
      ? `INSERT IGNORE INTO notifications (user_id, dedupe_key, title, message, type, link)
         VALUES (?, ?, ?, ?, ?, ?)`
      : `INSERT INTO notifications (user_id, title, message, type, link)
         VALUES (?, ?, ?, ?, ?)`;
    const params = dedupeKey
      ? [userId, dedupeKey, title, message, safeType, link || '']
      : [userId, title, message, safeType, link || ''];

    const result = await query(sql, params);
    if (!result.insertId) {
      return null;
    }

    const rows = await query('SELECT * FROM notifications WHERE id = ? LIMIT 1', [result.insertId]);
    if (!rows[0]) return null;

    const payload = formatNotification(rows[0]);
    if (io) {
      io.to(`user:${userId}`).emit('notification:new', payload);
    }
    return payload;
  } catch (err) {
    console.error('Failed to save notification:', err.message);
    return null;
  }
};

export const notifyAdmins = async ({
  title,
  message,
  type = 'System',
  link = '',
  dedupeKey = null,
  excludeUserId = null,
  io = null,
}) => {
  try {
    const admins = await query("SELECT id FROM users WHERE role = 'admin' AND is_active = 1");
    await Promise.all(
      admins
        .filter((a) => !excludeUserId || String(a.id) !== String(excludeUserId))
        .map((a) =>
          createNotification({
            userId: a.id,
            title,
            message,
            type,
            link,
            dedupeKey,
            io,
          })
        )
    );
  } catch (err) {
    console.error('Failed to notify admins:', err.message);
  }
};

export const notifyEmployee = async ({
  employeeId,
  title,
  message,
  type = 'System',
  link = '',
  dedupeKey = null,
  excludeUserId = null,
  io = null,
}) => {
  if (!employeeId) return;
  try {
    const users = await query(
      "SELECT id FROM users WHERE employee_id = ? AND role = 'employee' AND is_active = 1 LIMIT 1",
      [employeeId]
    );
    const target = users[0];
    if (!target) return;
    if (excludeUserId && String(target.id) === String(excludeUserId)) return;

    await createNotification({
      userId: target.id,
      title,
      message,
      type,
      link,
      dedupeKey,
      io,
    });
  } catch (err) {
    console.error('Failed to notify employee:', err.message);
  }
};

export const syncReminderNotifications = async (user) => {
  const todayIst = getIndiaDateString();

  try {
    if (user.role === 'admin') {
      const [pendingLeaves, activeEmpRows, markedTodayRows] = await Promise.all([
        query(
          `SELECT l.id, l.leave_type, e.name AS emp_name
           FROM leaves l JOIN employees e ON e.id = l.employee_id
           WHERE l.status = 'Pending' ORDER BY l.created_at DESC LIMIT 5`
        ),
        query("SELECT COUNT(*) AS total FROM employees WHERE status = 'active'"),
        query('SELECT COUNT(*) AS total FROM attendance WHERE date = ?', [todayIst]),
      ]);

      for (const leave of pendingLeaves) {
        await createNotification({
          userId: user.id,
          dedupeKey: `leave-pending-${leave.id}`,
          title: 'Pending leave request',
          message: `${leave.emp_name} requested ${leave.leave_type} leave.`,
          type: 'Leave',
          link: '/leaves',
        });
      }

      const activeEmployees = Number(activeEmpRows[0]?.total || 0);
      const markedToday = Number(markedTodayRows[0]?.total || 0);
      const unmarked = Math.max(0, activeEmployees - markedToday);
      if (unmarked > 0) {
        await createNotification({
          userId: user.id,
          dedupeKey: `attendance-unmarked-${todayIst}`,
          title: 'Attendance reminder',
          message: `${unmarked} active employee${unmarked === 1 ? '' : 's'} have not checked in today.`,
          type: 'Attendance',
          link: '/attendance',
        });
      }
    } else if (user.employeeId) {
      const [myAttendanceToday, myTasks, myRecentLeaves] = await Promise.all([
        query('SELECT id FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1', [
          user.employeeId,
          todayIst,
        ]),
        query(
          "SELECT id, title, status, priority FROM tasks WHERE assigned_to = ? AND status <> 'Done' ORDER BY created_at DESC LIMIT 5",
          [user.employeeId]
        ),
        query(
          "SELECT id, leave_type, status FROM leaves WHERE employee_id = ? AND status <> 'Pending' ORDER BY updated_at DESC LIMIT 5",
          [user.employeeId]
        ),
      ]);

      if (!myAttendanceToday.length) {
        await createNotification({
          userId: user.id,
          dedupeKey: `my-checkin-reminder-${todayIst}`,
          title: 'Check-in pending',
          message: 'You have not checked in for today yet.',
          type: 'Attendance',
          link: '/my-attendance',
        });
      }

      for (const task of myTasks) {
        await createNotification({
          userId: user.id,
          dedupeKey: `task-open-${task.id}`,
          title: `Task: ${task.title}`,
          message: `Status: ${task.status} (${task.priority} priority)`,
          type: 'Task',
          link: '/tasks',
        });
      }

      for (const leave of myRecentLeaves) {
        await createNotification({
          userId: user.id,
          dedupeKey: `leave-status-${leave.id}-${leave.status}`,
          title: `Leave ${leave.status}`,
          message: `Your ${leave.leave_type} leave request was ${leave.status.toLowerCase()}.`,
          type: 'Leave',
          link: '/my-leaves',
        });
      }
    }
  } catch (err) {
    console.error('Failed to sync reminder notifications:', err.message);
  }
};
