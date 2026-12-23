import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapLeave } from '../utils/serializers.js';
import { compareEmployeeCodes } from '../utils/sorting.js';
import { notifyAdmins, notifyEmployee } from '../utils/notifications.js';

const router = express.Router();

const SELECT_LEAVES = `
  SELECT l.*,
         e.employee_code AS emp_code, e.name AS emp_name, e.email AS emp_email, e.department AS emp_department,
         a.name AS approver_name, a.email AS approver_email
  FROM leaves l
  JOIN employees e ON e.id = l.employee_id
  LEFT JOIN employees a ON a.id = l.approved_by
`;

const syncLeaveToAttendance = async (leave) => {
  const startStr = String(leave.from_date).split('T')[0];
  const endStr = String(leave.to_date).split('T')[0];
  let current = new Date(`${startStr}T00:00:00.000Z`);
  const end = new Date(`${endStr}T00:00:00.000Z`);

  let daysSynced = 0;
  while (current <= end && daysSynced < 31) {
    const dateStr = current.toISOString().split('T')[0];
    const remarks = `Approved ${leave.leave_type} Leave: ${leave.reason}`;
    await query(
      `INSERT INTO attendance (employee_id, date, status, remarks)
       VALUES (?, ?, 'Leave', ?)
       ON DUPLICATE KEY UPDATE status = 'Leave', remarks = VALUES(remarks)`,
      [leave.employee_id, dateStr, remarks]
    );
    current = new Date(current);
    current.setUTCDate(current.getUTCDate() + 1);
    daysSynced += 1;
  }
};

// GET all leave requests
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, employeeId } = req.query;
    const conditions = [];
    const params = [];

    if (status) {
      conditions.push('l.status = ?');
      params.push(status);
    }

    if (req.user.role === 'employee') {
      if (!req.user.employeeId) return res.status(200).json([]);
      conditions.push('l.employee_id = ?');
      params.push(req.user.employeeId);
    } else if (employeeId) {
      conditions.push('l.employee_id = ?');
      params.push(employeeId);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(`${SELECT_LEAVES} ${whereClause} ORDER BY l.created_at DESC`, params);
    rows.sort((a, b) => compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name));
    res.status(200).json(rows.map(mapLeave));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET pending leave requests
router.get('/status/pending', authenticate, async (req, res) => {
  try {
    const conditions = ["l.status = 'Pending'"];
    const params = [];

    if (req.user.role === 'employee') {
      if (!req.user.employeeId) return res.status(200).json([]);
      conditions.push('l.employee_id = ?');
      params.push(req.user.employeeId);
    }

    const rows = await query(
      `${SELECT_LEAVES} WHERE ${conditions.join(' AND ')} ORDER BY l.created_at DESC`,
      params
    );
    rows.sort((a, b) => compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name));
    res.status(200).json(rows.map(mapLeave));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST create leave request
router.post('/', authenticate, async (req, res) => {
  try {
    const { employeeId, fromDate, toDate, reason, leaveType } = req.body;
    const targetEmployeeId = req.user.role === 'employee' ? req.user.employeeId : employeeId;

    if (!targetEmployeeId || !fromDate || !toDate || !reason) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    const empRows = await query('SELECT id FROM employees WHERE id = ? LIMIT 1', [targetEmployeeId]);
    if (!empRows.length) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    if (new Date(toDate) < new Date(fromDate)) {
      return res.status(400).json({ message: 'End date cannot be before start date' });
    }

    const result = await query(
      `INSERT INTO leaves (employee_id, from_date, to_date, reason, leave_type)
       VALUES (?, ?, ?, ?, ?)`,
      [
        targetEmployeeId,
        String(fromDate).split('T')[0],
        String(toDate).split('T')[0],
        reason.trim(),
        leaveType || 'Casual',
      ]
    );

    const rows = await query(`${SELECT_LEAVES} WHERE l.id = ? LIMIT 1`, [result.insertId]);
    const createdLeave = rows[0];
    await notifyAdmins({
      dedupeKey: `leave-pending-${createdLeave.id}`,
      title: 'Pending leave request',
      message: `${createdLeave.emp_name || 'An employee'} requested ${createdLeave.leave_type} leave.`,
      type: 'Leave',
      link: '/leaves',
      excludeUserId: req.user.id,
      io: req.app.get('io'),
    });
    res.status(201).json(mapLeave(createdLeave));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT update leave request (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { status, remarks, approvedBy } = req.body;

    if (!status || !['Pending', 'Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ message: 'Valid status is required' });
    }

    const existing = await query('SELECT * FROM leaves WHERE id = ? LIMIT 1', [req.params.id]);
    if (!existing[0]) {
      return res.status(404).json({ message: 'Leave request not found' });
    }

    await query('UPDATE leaves SET status = ?, remarks = ?, approved_by = ? WHERE id = ?', [
      status,
      remarks !== undefined ? remarks : existing[0].remarks,
      approvedBy || existing[0].approved_by,
      req.params.id,
    ]);

    const rows = await query(`${SELECT_LEAVES} WHERE l.id = ? LIMIT 1`, [req.params.id]);
    const updated = rows[0];

    if (status === 'Approved') {
      await syncLeaveToAttendance(updated);
    }

    if (status === 'Approved' || status === 'Rejected') {
      await notifyEmployee({
        employeeId: updated.employee_id,
        dedupeKey: `leave-status-${updated.id}-${status}`,
        title: `Leave ${status}`,
        message: `Your ${updated.leave_type} leave request was ${status.toLowerCase()}.`,
        type: 'Leave',
        link: '/my-leaves',
        io: req.app.get('io'),
      });
    }

    res.status(200).json(mapLeave(updated));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE leave request
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const rows = await query('SELECT * FROM leaves WHERE id = ? LIMIT 1', [req.params.id]);
    const leave = rows[0];
    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found' });
    }

    if (req.user.role === 'employee') {
      if (String(leave.employee_id) !== req.user.employeeId) {
        return res.status(403).json({ message: 'Forbidden: cannot delete another employee leave' });
      }
      if (leave.status !== 'Pending') {
        return res.status(400).json({ message: 'Only pending leave requests can be cancelled' });
      }
    }

    await query('DELETE FROM leaves WHERE id = ?', [req.params.id]);
    res.status(200).json({ message: 'Leave request deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET single leave request
router.get('/:id', authenticate, async (req, res) => {
  try {
    const rows = await query(`${SELECT_LEAVES} WHERE l.id = ? LIMIT 1`, [req.params.id]);
    const leave = rows[0];
    if (!leave) {
      return res.status(404).json({ message: 'Leave request not found' });
    }

    if (req.user.role === 'employee' && String(leave.employee_id) !== req.user.employeeId) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    res.status(200).json(mapLeave(leave));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
