import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapTask } from '../utils/serializers.js';

const router = express.Router();

const VALID_STATUSES = ['Todo', 'In Progress', 'Review', 'Done'];
const VALID_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const SELECT_TASKS = `
  SELECT t.*,
         e.name AS assignee_name, e.email AS assignee_email, e.department AS assignee_department, e.role AS assignee_role,
         u.name AS assigner_name, u.email AS assigner_email
  FROM tasks t
  JOIN employees e ON e.id = t.assigned_to
  LEFT JOIN users u ON u.id = t.assigned_by
`;

const syncCompletedCount = async (employeeId) => {
  if (!employeeId) return;
  const rows = await query(
    "SELECT COUNT(*) AS done_count FROM tasks WHERE assigned_to = ? AND status = 'Done'",
    [employeeId]
  );
  const doneCount = Number(rows[0]?.done_count || 0);
  await query(
    'UPDATE employees SET projects_completed = GREATEST(projects_completed, ?) WHERE id = ?',
    [doneCount, employeeId]
  );
};

// GET all tasks (Admin: all; Employee: own assigned tasks)
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, priority, assignedTo } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role === 'employee') {
      if (!req.user.employeeId) return res.status(200).json([]);
      conditions.push('t.assigned_to = ?');
      params.push(req.user.employeeId);
    } else if (assignedTo) {
      conditions.push('t.assigned_to = ?');
      params.push(assignedTo);
    }

    if (status && VALID_STATUSES.includes(status)) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (priority && VALID_PRIORITIES.includes(priority)) {
      conditions.push('t.priority = ?');
      params.push(priority);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(`${SELECT_TASKS} ${whereClause} ORDER BY t.created_at DESC`, params);
    res.status(200).json(rows.map(mapTask));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST create task (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { title, description, assignedTo, status, priority, dueDate, estimatedHours } = req.body;

    if (!title?.trim() || !assignedTo) {
      return res.status(400).json({ message: 'Task title and assignee are required' });
    }

    const empRows = await query('SELECT id FROM employees WHERE id = ? LIMIT 1', [assignedTo]);
    if (!empRows.length) {
      return res.status(404).json({ message: 'Assigned employee not found' });
    }

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid task status' });
    }
    if (priority && !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: 'Invalid task priority' });
    }

    const taskStatus = status || 'Todo';
    const completedAt = taskStatus === 'Done' ? new Date() : null;

    const result = await query(
      `INSERT INTO tasks (title, description, assigned_to, assigned_by, status, priority, due_date, completed_at, estimated_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        description?.trim() || '',
        assignedTo,
        req.user.id,
        taskStatus,
        priority || 'Medium',
        dueDate ? String(dueDate).split('T')[0] : null,
        completedAt,
        Number(estimatedHours) || 0,
      ]
    );

    if (taskStatus === 'Done') {
      await syncCompletedCount(assignedTo);
    }

    const rows = await query(`${SELECT_TASKS} WHERE t.id = ? LIMIT 1`, [result.insertId]);
    res.status(201).json(mapTask(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT update task
router.put('/:id', authenticate, async (req, res) => {
  try {
    const existing = await query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (req.user.role === 'employee') {
      if (String(current.assigned_to) !== req.user.employeeId) {
        return res.status(403).json({ message: 'You can only update your own assigned tasks' });
      }
      const { status, loggedHours } = req.body;
      const nextStatus = status !== undefined ? status : current.status;
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: 'Invalid task status' });
      }
      const nextCompletedAt =
        nextStatus === 'Done' ? current.completed_at || new Date() : null;
      const nextLogged =
        loggedHours !== undefined ? Math.max(0, Number(loggedHours) || 0) : current.logged_hours;

      await query(
        'UPDATE tasks SET status = ?, completed_at = ?, logged_hours = ? WHERE id = ?',
        [nextStatus, nextCompletedAt, nextLogged, current.id]
      );
    } else {
      const {
        title,
        description,
        assignedTo,
        status,
        priority,
        dueDate,
        estimatedHours,
        loggedHours,
      } = req.body;

      const nextStatus = status !== undefined ? status : current.status;
      const nextPriority = priority !== undefined ? priority : current.priority;
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: 'Invalid task status' });
      }
      if (!VALID_PRIORITIES.includes(nextPriority)) {
        return res.status(400).json({ message: 'Invalid task priority' });
      }

      const nextCompletedAt =
        nextStatus === 'Done' ? current.completed_at || new Date() : null;

      await query(
        `UPDATE tasks
         SET title = ?, description = ?, assigned_to = ?, status = ?, priority = ?,
             due_date = ?, completed_at = ?, estimated_hours = ?, logged_hours = ?
         WHERE id = ?`,
        [
          title !== undefined ? title.trim() : current.title,
          description !== undefined ? description.trim() : current.description,
          assignedTo !== undefined ? assignedTo : current.assigned_to,
          nextStatus,
          nextPriority,
          dueDate !== undefined ? (dueDate ? String(dueDate).split('T')[0] : null) : current.due_date,
          nextCompletedAt,
          estimatedHours !== undefined
            ? Math.max(0, Number(estimatedHours) || 0)
            : current.estimated_hours,
          loggedHours !== undefined ? Math.max(0, Number(loggedHours) || 0) : current.logged_hours,
          current.id,
        ]
      );
    }

    const rows = await query(`${SELECT_TASKS} WHERE t.id = ? LIMIT 1`, [current.id]);
    const updated = rows[0];
    if (updated.status === 'Done') {
      await syncCompletedCount(updated.assigned_to);
    }

    res.status(200).json(mapTask(updated));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE task (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const result = await query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Task not found' });
    }
    res.status(200).json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
