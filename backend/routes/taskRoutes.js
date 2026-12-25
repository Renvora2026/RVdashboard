import express from 'express';
import { query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { mapTask } from '../utils/serializers.js';
import { compareEmployeeCodes, sortByEmployeeCode } from '../utils/sorting.js';
import { createNotification, notifyEmployee } from '../utils/notifications.js';

const router = express.Router();

const VALID_STATUSES = ['Todo', 'In Progress', 'Review', 'Done'];
const STATUS_ORDER = {
  Todo: 0,
  'In Progress': 1,
  Review: 2,
  Done: 3,
};
const VALID_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const SELECT_TASKS = `
  SELECT t.*,
         p.name AS project_name, p.status AS project_status,
         e.name AS assignee_name, e.email AS assignee_email,
         e.department AS assignee_department, e.role AS assignee_role, e.employee_code AS assignee_code,
         eu.id AS emp_user_id, eu.avatar_url AS assignee_avatar,
         au.name AS user_assignee_name, au.email AS user_assignee_email, au.avatar_url AS user_assignee_avatar,
         u.name AS assigner_name, u.email AS assigner_email, u.role AS assigner_role, u.avatar_url AS assigner_avatar
  FROM tasks t
  LEFT JOIN projects p ON p.id = t.project_id
  LEFT JOIN employees e ON e.id = t.assigned_to
  LEFT JOIN users eu ON eu.employee_id = e.id AND eu.role = 'employee'
  LEFT JOIN users au ON au.id = t.assigned_to_user_id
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

const resolveAssignee = async ({ assigneeKey, assignedTo, assignedToUserId }) => {
  const raw = String(assigneeKey || '').trim();

  if (raw.startsWith('user:') || assignedToUserId) {
    const userId = Number(raw.startsWith('user:') ? raw.slice(5) : assignedToUserId);
    if (!userId) return { error: 'Valid employee assignee is required' };
    const uRows = await query(
      'SELECT id, role, employee_id, is_active FROM users WHERE id = ? AND is_active = 1 LIMIT 1',
      [userId]
    );
    if (!uRows.length) return { error: 'Selected user was not found or is inactive' };
    if (uRows[0].role === 'admin' || !uRows[0].employee_id) {
      return { error: 'Tasks cannot be assigned to an Admin user' };
    }
    return {
      assignedTo: Number(uRows[0].employee_id),
      assignedToUserId: uRows[0].id,
    };
  }

  const empId = Number(raw.startsWith('emp:') ? raw.slice(4) : assignedTo);
  if (!empId) return { error: 'Assignee is required' };

  const empRows = await query('SELECT id FROM employees WHERE id = ? LIMIT 1', [empId]);
  if (!empRows.length) return { error: 'Assigned employee not found' };

  const linkedUsers = await query(
    "SELECT id FROM users WHERE employee_id = ? AND role = 'employee' LIMIT 1",
    [empId]
  );
  return {
    assignedTo: empId,
    assignedToUserId: linkedUsers[0]?.id || null,
  };
};

// GET /api/tasks/meta — Projects + team members + all active employees/interns
router.get('/meta', authenticate, async (req, res) => {
  try {
    const [projectRows, memberRows, empRows] = await Promise.all([
      query('SELECT id, name, status FROM projects ORDER BY created_at DESC'),
      query(
        `SELECT pm.project_id, pm.employee_id, pm.role_in_project, pm.is_lead,
                e.name, e.email, e.department, e.role, e.employee_code, e.status,
                u.id AS user_id, u.avatar_url
         FROM project_members pm
         JOIN employees e ON e.id = pm.employee_id
         LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
         ORDER BY pm.is_lead DESC, e.name ASC`
      ),
      query(
        `SELECT e.id, e.employee_code, e.name, e.email, e.department, e.role,
                u.id AS user_id, u.avatar_url
         FROM employees e
         LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
         WHERE e.status = 'active'
         ORDER BY e.name ASC`
      ),
    ]);

    const membersByProject = {};
    for (const m of memberRows) {
      if (!membersByProject[m.project_id]) membersByProject[m.project_id] = [];
      membersByProject[m.project_id].push({
        assigneeKey: `emp:${m.employee_id}`,
        employeeId: String(m.employee_id),
        userId: m.user_id ? String(m.user_id) : null,
        employeeCode: m.employee_code || '',
        avatarUrl: m.avatar_url || '',
        name: m.name,
        email: m.email,
        department: m.department,
        role: m.role,
        roleInProject: m.role_in_project,
        isLead: Boolean(m.is_lead),
      });
    }
    for (const list of Object.values(membersByProject)) {
      list.sort((a, b) => {
        if (a.isLead !== b.isLead) return a.isLead ? -1 : 1;
        return compareEmployeeCodes(a.employeeCode, b.employeeCode, a.name, b.name);
      });
    }

    const projects = projectRows.map((p) => ({
      _id: String(p.id),
      name: p.name,
      status: p.status,
      teamMembers: membersByProject[p.id] || [],
    }));

    const assignees = sortByEmployeeCode(
      empRows.map((e) => ({
        assigneeKey: `emp:${e.id}`,
        userId: e.user_id ? String(e.user_id) : null,
        employeeId: String(e.id),
        employeeCode: e.employee_code || '',
        avatarUrl: e.avatar_url || '',
        name: e.name,
        email: e.email,
        department: e.department,
        role: e.role,
        isAdmin: false,
      }))
    );

    res.status(200).json({ projects, assignees });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET all tasks (All authenticated users can view all tasks)
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, priority, projectId, assignedTo, assignedBy } = req.query;
    const conditions = [];
    const params = [];

    if (status && VALID_STATUSES.includes(status)) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (priority && VALID_PRIORITIES.includes(priority)) {
      conditions.push('t.priority = ?');
      params.push(priority);
    }
    if (projectId === 'none') {
      conditions.push('t.project_id IS NULL');
    } else if (projectId) {
      conditions.push('t.project_id = ?');
      params.push(Number(projectId));
    }
    if (assignedTo) {
      const rawAssignee = String(assignedTo);
      if (rawAssignee.startsWith('user:')) {
        conditions.push('t.assigned_to_user_id = ?');
        params.push(Number(rawAssignee.slice(5)));
      } else if (rawAssignee.startsWith('emp:')) {
        conditions.push('t.assigned_to = ?');
        params.push(Number(rawAssignee.slice(4)));
      } else {
        conditions.push('t.assigned_to = ?');
        params.push(Number(rawAssignee));
      }
    }
    if (assignedBy) {
      conditions.push('t.assigned_by = ?');
      params.push(Number(assignedBy));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(`${SELECT_TASKS} ${whereClause} ORDER BY t.created_at DESC`, params);
    res.status(200).json(rows.map(mapTask));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST create task (Anyone can assign/request a task to anyone — Admin or Employee)
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      projectId,
      title,
      description,
      solution,
      assigneeKey,
      assignedTo,
      assignedToUserId,
      status,
      priority,
      dueDate,
      estimatedHours,
    } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({ message: 'Task title is required' });
    }

    const resolved = await resolveAssignee({ assigneeKey, assignedTo, assignedToUserId });
    if (resolved.error) {
      return res.status(400).json({ message: resolved.error });
    }

    let resolvedProjectId = null;
    if (projectId) {
      const pRows = await query('SELECT id FROM projects WHERE id = ? LIMIT 1', [Number(projectId)]);
      if (!pRows.length) {
        return res.status(404).json({ message: 'Selected project not found' });
      }
      resolvedProjectId = pRows[0].id;
    }

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid task status' });
    }
    if (priority && !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ message: 'Invalid task priority' });
    }

    const taskStatus = status || 'Todo';
    const trimmedSolution = String(solution || '').trim();
    if (taskStatus === 'Done' && !trimmedSolution) {
      return res.status(400).json({
        message: 'Please describe the solution you implemented before marking this task as Done.',
      });
    }
    const completedAt = taskStatus === 'Done' ? new Date() : null;

    const result = await query(
      `INSERT INTO tasks (project_id, title, description, solution, assigned_to, assigned_to_user_id, assigned_by, status, priority, due_date, completed_at, estimated_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        resolvedProjectId,
        title.trim(),
        description?.trim() || '',
        trimmedSolution,
        resolved.assignedTo,
        resolved.assignedToUserId,
        req.user.id,
        taskStatus,
        priority || 'Medium',
        dueDate ? String(dueDate).split('T')[0] : null,
        completedAt,
        Number(estimatedHours) || 0,
      ]
    );

    if (taskStatus === 'Done' && resolved.assignedTo) {
      await syncCompletedCount(resolved.assignedTo);
    }

    const rows = await query(`${SELECT_TASKS} WHERE t.id = ? LIMIT 1`, [result.insertId]);
    const createdTask = rows[0];
    await notifyEmployee({
      employeeId: createdTask.assigned_to,
      dedupeKey: `task-open-${createdTask.id}`,
      title: `New Task: ${createdTask.title}`,
      message: `${req.user.name || 'Someone'} assigned you a ${createdTask.priority} priority task.`,
      type: 'Task',
      link: '/tasks',
      excludeUserId: req.user.id,
      io: req.app.get('io'),
    });
    res.status(201).json(mapTask(createdTask));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT update task
// - Admin or task creator can edit all fields
// - Assignee can update status and loggedHours
router.put('/:id', authenticate, async (req, res) => {
  try {
    const existing = await query('SELECT * FROM tasks WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isAdmin = req.user.role === 'admin';
    const isCreator = current.assigned_by && String(current.assigned_by) === String(req.user.id);
    const isAssignee =
      (current.assigned_to &&
        req.user.employeeId &&
        String(current.assigned_to) === String(req.user.employeeId)) ||
      (current.assigned_to_user_id && String(current.assigned_to_user_id) === String(req.user.id));

    if (!isAdmin && !isCreator && !isAssignee) {
      return res.status(403).json({
        message: 'Only the assignee, task creator, or Admin can update this task',
      });
    }

    if (!isAdmin && !isCreator) {
      const { status, loggedHours, solution } = req.body;
      const nextStatus = status !== undefined ? status : current.status;
      if (!VALID_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ message: 'Invalid task status' });
      }
      // Employees can only progress tasks forward, never backward
      if (STATUS_ORDER[nextStatus] < STATUS_ORDER[current.status]) {
        return res.status(400).json({
          message: `Cannot move task status backward from "${current.status}" to "${nextStatus}". Only an Admin can revert or reopen a task.`,
        });
      }
      const nextSolution =
        solution !== undefined ? String(solution || '').trim() : String(current.solution || '').trim();
      if (nextStatus === 'Done' && !nextSolution) {
        return res.status(400).json({
          message: 'Please describe the solution you implemented before marking this task as Done.',
        });
      }
      const nextCompletedAt =
        nextStatus === 'Done' ? current.completed_at || new Date() : null;
      const nextLogged =
        loggedHours !== undefined ? Math.max(0, Number(loggedHours) || 0) : current.logged_hours;

      await query(
        'UPDATE tasks SET status = ?, solution = ?, completed_at = ?, logged_hours = ? WHERE id = ?',
        [nextStatus, nextSolution, nextCompletedAt, nextLogged, current.id]
      );
    } else {
      const {
        projectId,
        title,
        description,
        solution,
        assigneeKey,
        assignedTo,
        assignedToUserId,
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
      // Non-admin creators also cannot move task status backward
      if (!isAdmin && STATUS_ORDER[nextStatus] < STATUS_ORDER[current.status]) {
        return res.status(400).json({
          message: `Cannot move task status backward from "${current.status}" to "${nextStatus}". Only an Admin can revert or reopen a task.`,
        });
      }

      const nextSolution =
        solution !== undefined ? String(solution || '').trim() : String(current.solution || '').trim();
      if (nextStatus === 'Done' && !nextSolution) {
        return res.status(400).json({
          message: 'Please describe the solution you implemented before marking this task as Done.',
        });
      }

      let nextProjectId = current.project_id;
      if (projectId !== undefined) {
        if (!projectId) {
          nextProjectId = null;
        } else {
          const pRows = await query('SELECT id FROM projects WHERE id = ? LIMIT 1', [Number(projectId)]);
          if (!pRows.length) return res.status(404).json({ message: 'Selected project not found' });
          nextProjectId = pRows[0].id;
        }
      }

      let nextAssignedTo = current.assigned_to;
      let nextAssignedToUserId = current.assigned_to_user_id;
      if (assigneeKey !== undefined || assignedTo !== undefined || assignedToUserId !== undefined) {
        const resolved = await resolveAssignee({ assigneeKey, assignedTo, assignedToUserId });
        if (resolved.error) return res.status(400).json({ message: resolved.error });
        nextAssignedTo = resolved.assignedTo;
        nextAssignedToUserId = resolved.assignedToUserId;
      }

      const nextCompletedAt =
        nextStatus === 'Done' ? current.completed_at || new Date() : null;

      await query(
        `UPDATE tasks
         SET project_id = ?, title = ?, description = ?, solution = ?, assigned_to = ?, assigned_to_user_id = ?,
             status = ?, priority = ?, due_date = ?, completed_at = ?, estimated_hours = ?, logged_hours = ?
         WHERE id = ?`,
        [
          nextProjectId,
          title !== undefined ? title.trim() : current.title,
          description !== undefined ? description.trim() : current.description,
          nextSolution,
          nextAssignedTo,
          nextAssignedToUserId,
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
    if (updated.status === 'Done' && updated.assigned_to) {
      await syncCompletedCount(updated.assigned_to);
    }

    const io = req.app.get('io');
    if (updated.status !== current.status) {
      if (updated.assigned_by && String(updated.assigned_by) !== String(req.user.id)) {
        await createNotification({
          userId: updated.assigned_by,
          title: `Task ${updated.status}: ${updated.title}`,
          message: `${req.user.name || 'Assignee'} updated task status to ${updated.status}.`,
          type: 'Task',
          link: '/tasks',
          io,
        });
      }
      await notifyEmployee({
        employeeId: updated.assigned_to,
        title: `Task ${updated.status}: ${updated.title}`,
        message: `${req.user.name || 'Someone'} updated task status to ${updated.status}.`,
        type: 'Task',
        link: '/tasks',
        excludeUserId: req.user.id,
        io,
      });
    } else if (
      updated.assigned_to &&
      String(updated.assigned_to) !== String(current.assigned_to || '')
    ) {
      await notifyEmployee({
        employeeId: updated.assigned_to,
        dedupeKey: `task-open-${updated.id}`,
        title: `Task Assigned: ${updated.title}`,
        message: `${req.user.name || 'Someone'} assigned this task to you.`,
        type: 'Task',
        link: '/tasks',
        excludeUserId: req.user.id,
        io,
      });
    }

    res.status(200).json(mapTask(updated));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE task (Admin or task creator)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const existing = await query('SELECT id, assigned_by FROM tasks WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (!existing.length) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const isAdmin = req.user.role === 'admin';
    const isCreator = existing[0].assigned_by && String(existing[0].assigned_by) === String(req.user.id);
    if (!isAdmin && !isCreator) {
      return res.status(403).json({ message: 'Only the task creator or Admin can delete this task' });
    }

    await query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    res.status(200).json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
