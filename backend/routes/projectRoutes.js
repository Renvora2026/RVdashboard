import express from 'express';
import { getPool, query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { compareEmployeeCodes } from '../utils/sorting.js';
import { notifyEmployee } from '../utils/notifications.js';

const router = express.Router();

const VALID_STATUSES = ['Planned', 'In Progress', 'On Hold', 'Completed'];

const loadProjectsWithMembers = async (projectId = null, employeeId = null) => {
  const conditions = [];
  const params = [];

  if (projectId) {
    conditions.push('p.id = ?');
    params.push(projectId);
  }
  if (employeeId) {
    conditions.push(
      '(p.lead_employee_id = ? OR EXISTS (SELECT 1 FROM project_members pmf WHERE pmf.project_id = p.id AND pmf.employee_id = ?))'
    );
    params.push(employeeId, employeeId);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const projects = await query(
    `SELECT p.*,
            l.employee_code AS lead_code, l.name AS lead_name, l.email AS lead_email,
            l.department AS lead_department, l.role AS lead_role, lu.avatar_url AS lead_avatar
     FROM projects p
     LEFT JOIN employees l ON l.id = p.lead_employee_id
     LEFT JOIN users lu ON lu.employee_id = l.id AND lu.role = 'employee'
     ${whereClause}
     ORDER BY p.created_at DESC`,
    params
  );

  if (!projects.length) return [];

  const projectIds = projects.map((p) => p.id);
  const placeholders = projectIds.map(() => '?').join(',');
  const [memberRows, taskStatRows] = await Promise.all([
    query(
      `SELECT pm.*, e.employee_code, e.name, e.email, e.department, e.role, u.avatar_url
       FROM project_members pm
       JOIN employees e ON e.id = pm.employee_id
       LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
       WHERE pm.project_id IN (${placeholders})
       ORDER BY pm.is_lead DESC, e.name ASC`,
      projectIds
    ),
    query(
      `SELECT project_id,
              COUNT(*) AS total_tasks,
              SUM(status = 'Done') AS done_tasks,
              SUM(status IN ('In Progress', 'Review')) AS active_tasks,
              SUM(status = 'Todo') AS todo_tasks
       FROM tasks
       WHERE project_id IN (${placeholders})
       GROUP BY project_id`,
      projectIds
    ),
  ]);

  const membersByProject = {};
  for (const m of memberRows) {
    if (!membersByProject[m.project_id]) membersByProject[m.project_id] = [];
    membersByProject[m.project_id].push({
      _id: String(m.employee_id),
      employeeId: String(m.employee_id),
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

  const taskStatsByProject = {};
  for (const s of taskStatRows) {
    const total = Number(s.total_tasks || 0);
    const done = Number(s.done_tasks || 0);
    taskStatsByProject[s.project_id] = {
      total,
      done,
      inProgress: Number(s.active_tasks || 0),
      todo: Number(s.todo_tasks || 0),
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }

  return projects.map((p) => {
    const teamMembers = membersByProject[p.id] || [];
    const myMembership = employeeId
      ? teamMembers.find((m) => String(m.employeeId) === String(employeeId))
      : null;
    const taskProgress = taskStatsByProject[p.id] || {
      total: 0,
      done: 0,
      inProgress: 0,
      todo: 0,
      percent: 0,
    };

    const base = {
      _id: String(p.id),
      id: p.id,
      name: p.name,
      description: p.description || '',
      clientName: p.client_name || '',
      startDate: p.start_date,
      endDate: p.end_date || null,
      status: p.status,
      taskProgress,
      leadEmployee: p.lead_employee_id
        ? {
            _id: String(p.lead_employee_id),
            employeeCode: p.lead_code || '',
            avatarUrl: p.lead_avatar || '',
            name: p.lead_name,
            email: p.lead_email,
            department: p.lead_department,
            role: p.lead_role,
          }
        : null,
      leadEmployeeId: p.lead_employee_id ? String(p.lead_employee_id) : '',
      teamMembers,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };

    if (employeeId) {
      base.myRoleInProject =
        String(p.lead_employee_id || '') === String(employeeId)
          ? 'Project Lead'
          : myMembership?.roleInProject || 'Member';
      base.isMyLead = String(p.lead_employee_id || '') === String(employeeId);
    } else {
      base.costing = Number(p.costing || 0);
    }

    return base;
  });
};

const syncProjectMembers = async (conn, projectId, leadEmployeeId, teamMembers = []) => {
  await conn.execute('DELETE FROM project_members WHERE project_id = ?', [projectId]);

  const uniqueMap = new Map();
  if (Array.isArray(teamMembers)) {
    for (const item of teamMembers) {
      const empId = typeof item === 'object' ? item.employeeId : item;
      if (!empId) continue;
      uniqueMap.set(String(empId), {
        employeeId: Number(empId),
        roleInProject:
          typeof item === 'object' && item.roleInProject
            ? item.roleInProject.trim()
            : 'Member',
      });
    }
  }

  if (leadEmployeeId) {
    const existingLead = uniqueMap.get(String(leadEmployeeId));
    uniqueMap.set(String(leadEmployeeId), {
      employeeId: Number(leadEmployeeId),
      roleInProject: existingLead?.roleInProject && existingLead.roleInProject !== 'Member'
        ? existingLead.roleInProject
        : 'Project Lead',
    });
  }

  for (const [key, member] of uniqueMap.entries()) {
    const isLead = leadEmployeeId && key === String(leadEmployeeId) ? 1 : 0;
    await conn.execute(
      `INSERT INTO project_members (project_id, employee_id, role_in_project, is_lead)
       VALUES (?, ?, ?, ?)`,
      [projectId, member.employeeId, isLead ? 'Project Lead' : member.roleInProject, isLead]
    );
  }
};

// GET projects (Admin: all projects; Employee: only projects they lead or belong to)
router.get('/', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const projects = await loadProjectsWithMembers();
      return res.status(200).json(projects);
    }

    if (!req.user.employeeId) {
      return res.status(200).json([]);
    }

    const projects = await loadProjectsWithMembers(null, Number(req.user.employeeId));
    res.status(200).json(projects);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET single project details (Admin or assigned member/lead)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (!projectId) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }

    if (req.user.role === 'admin') {
      const [project] = await loadProjectsWithMembers(projectId);
      if (!project) return res.status(404).json({ message: 'Project not found' });
      return res.status(200).json(project);
    }

    if (!req.user.employeeId) {
      return res.status(403).json({ message: 'Forbidden: you do not have access to this project' });
    }

    const [project] = await loadProjectsWithMembers(projectId, Number(req.user.employeeId));
    if (!project) {
      return res.status(404).json({ message: 'Project not found or access denied' });
    }
    res.status(200).json(project);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST create project (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const {
      name,
      description,
      clientName,
      startDate,
      endDate,
      costing,
      status,
      leadEmployeeId,
      teamMembers,
    } = req.body;

    if (!name?.trim() || !startDate) {
      return res.status(400).json({ message: 'Project name and start date are required' });
    }
    if (endDate && new Date(endDate) < new Date(startDate)) {
      return res.status(400).json({ message: 'End date cannot be before start date' });
    }
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid project status' });
    }

    await conn.beginTransaction();

    const [result] = await conn.execute(
      `INSERT INTO projects (name, description, client_name, start_date, end_date, costing, status, lead_employee_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        description?.trim() || '',
        clientName?.trim() || '',
        String(startDate).split('T')[0],
        endDate ? String(endDate).split('T')[0] : null,
        Number(costing) || 0,
        status || 'Planned',
        leadEmployeeId ? Number(leadEmployeeId) : null,
      ]
    );

    const projectId = result.insertId;
    await syncProjectMembers(conn, projectId, leadEmployeeId, teamMembers);
    await conn.commit();

    const [created] = await loadProjectsWithMembers(projectId);
    const io = req.app.get('io');
    if (created?.teamMembers?.length) {
      await Promise.all(
        created.teamMembers.map((m) =>
          notifyEmployee({
            employeeId: m.employeeId,
            dedupeKey: `project-assigned-${projectId}-${m.employeeId}`,
            title: m.isLead ? `Project Lead: ${created.name}` : `Added to Project: ${created.name}`,
            message: m.isLead
              ? `You were assigned as Project Lead for ${created.name}.`
              : `You were added to the project team for ${created.name}.`,
            type: 'Project',
            link: '/my-projects',
            excludeUserId: req.user.id,
            io,
          })
        )
      );
    }
    res.status(201).json(created);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// PUT update project (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const existing = await query('SELECT * FROM projects WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const {
      name,
      description,
      clientName,
      startDate,
      endDate,
      costing,
      status,
      leadEmployeeId,
      teamMembers,
    } = req.body;

    const nextStart = startDate !== undefined ? String(startDate).split('T')[0] : current.start_date;
    const nextEnd =
      endDate !== undefined ? (endDate ? String(endDate).split('T')[0] : null) : current.end_date;

    if (nextEnd && new Date(nextEnd) < new Date(nextStart)) {
      return res.status(400).json({ message: 'End date cannot be before start date' });
    }
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid project status' });
    }

    const nextLeadId =
      leadEmployeeId !== undefined
        ? leadEmployeeId
          ? Number(leadEmployeeId)
          : null
        : current.lead_employee_id;

    await conn.beginTransaction();

    await conn.execute(
      `UPDATE projects
       SET name = ?, description = ?, client_name = ?, start_date = ?, end_date = ?,
           costing = ?, status = ?, lead_employee_id = ?
       WHERE id = ?`,
      [
        name !== undefined ? name.trim() : current.name,
        description !== undefined ? description.trim() : current.description,
        clientName !== undefined ? clientName.trim() : current.client_name,
        nextStart,
        nextEnd,
        costing !== undefined ? Number(costing) || 0 : current.costing,
        status !== undefined ? status : current.status,
        nextLeadId,
        current.id,
      ]
    );

    if (teamMembers !== undefined || leadEmployeeId !== undefined) {
      await syncProjectMembers(conn, current.id, nextLeadId, teamMembers);
    }

    await conn.commit();

    const [updated] = await loadProjectsWithMembers(current.id);
    res.status(200).json(updated);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// DELETE project (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const result = await query('DELETE FROM projects WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Project not found' });
    }
    res.status(200).json({ message: 'Project deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
