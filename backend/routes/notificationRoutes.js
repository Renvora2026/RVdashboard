import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

const getIndiaDateString = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

router.get('/', authenticate, async (req, res) => {
  try {
    const notifications = [];
    const todayIst = getIndiaDateString();

    if (req.user.role === 'admin') {
      const [pendingLeaves, activeEmpRows, markedTodayRows, openTaskRows] = await Promise.all([
        query(
          `SELECT l.id, l.leave_type, l.created_at, e.name AS emp_name
           FROM leaves l JOIN employees e ON e.id = l.employee_id
           WHERE l.status = 'Pending' ORDER BY l.created_at DESC LIMIT 3`
        ),
        query("SELECT COUNT(*) AS total FROM employees WHERE status = 'active'"),
        query('SELECT COUNT(*) AS total FROM attendance WHERE date = ?', [todayIst]),
        query("SELECT COUNT(*) AS total FROM tasks WHERE status <> 'Done'"),
      ]);

      for (const leave of pendingLeaves) {
        notifications.push({
          _id: `leave-${leave.id}`,
          title: 'Pending leave request',
          message: `${leave.emp_name} requested ${leave.leave_type} leave.`,
          time: new Date(leave.created_at).toLocaleDateString(),
          type: 'Leave',
          read: false,
        });
      }

      const activeEmployees = Number(activeEmpRows[0]?.total || 0);
      const markedToday = Number(markedTodayRows[0]?.total || 0);
      const unmarked = Math.max(0, activeEmployees - markedToday);
      if (unmarked > 0) {
        notifications.push({
          _id: 'attendance-unmarked',
          title: 'Attendance reminder',
          message: `${unmarked} active employee${unmarked === 1 ? '' : 's'} have not checked in today.`,
          time: 'Today',
          type: 'Attendance',
          read: false,
        });
      }

      const openTasks = Number(openTaskRows[0]?.total || 0);
      if (openTasks > 0) {
        notifications.push({
          _id: 'tasks-open',
          title: 'Active tasks',
          message: `${openTasks} task${openTasks === 1 ? '' : 's'} are currently in progress or pending.`,
          time: 'Live',
          type: 'Task',
          read: true,
        });
      }
    } else if (req.user.employeeId) {
      const [myAttendanceToday, myTasks, myRecentLeaves] = await Promise.all([
        query('SELECT id FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1', [
          req.user.employeeId,
          todayIst,
        ]),
        query(
          "SELECT id, title, status, priority, due_date FROM tasks WHERE assigned_to = ? AND status <> 'Done' ORDER BY created_at DESC LIMIT 3",
          [req.user.employeeId]
        ),
        query(
          "SELECT id, leave_type, status, updated_at FROM leaves WHERE employee_id = ? AND status <> 'Pending' ORDER BY updated_at DESC LIMIT 2",
          [req.user.employeeId]
        ),
      ]);

      if (!myAttendanceToday.length) {
        notifications.push({
          _id: 'my-checkin-reminder',
          title: 'Check-in pending',
          message: 'You have not checked in for today yet.',
          time: 'Today',
          type: 'Attendance',
          read: false,
        });
      }

      for (const task of myTasks) {
        notifications.push({
          _id: `task-${task.id}`,
          title: `Task: ${task.title}`,
          message: `Status: ${task.status} (${task.priority} priority)`,
          time: task.due_date ? `Due ${new Date(task.due_date).toLocaleDateString()}` : 'Active',
          type: 'Task',
          read: false,
        });
      }

      for (const leave of myRecentLeaves) {
        notifications.push({
          _id: `my-leave-${leave.id}`,
          title: `Leave ${leave.status}`,
          message: `Your ${leave.leave_type} leave request was ${leave.status.toLowerCase()}.`,
          time: new Date(leave.updated_at).toLocaleDateString(),
          type: 'Leave',
          read: true,
        });
      }
    }

    res.status(200).json(notifications);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
