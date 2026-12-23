import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapAttendance } from '../utils/serializers.js';
import { compareEmployeeCodes } from '../utils/sorting.js';
import { notifyEmployee } from '../utils/notifications.js';

const router = express.Router();

const VALID_STATUSES = ['Present', 'Absent', 'Leave', 'Half-Day'];
const VALID_WORK_MODES = ['Office', 'WFH'];
const INDIA_TIMEZONE = 'Asia/Kolkata';

const getIndiaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

const getIndiaTimeString = (date = new Date()) =>
  `${new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
    .format(date)
    .toUpperCase()} IST`;

const normalizeDateStr = (dateInput) => {
  if (!dateInput) return null;
  const datePart = String(dateInput).split('T')[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : null;
};

const SELECT_ATTENDANCE = `
  SELECT a.*, e.employee_code AS emp_code, e.name AS emp_name, e.email AS emp_email, e.department AS emp_department
  FROM attendance a
  JOIN employees e ON e.id = a.employee_id
`;

// GET all attendance records
router.get('/', authenticate, async (req, res) => {
  try {
    const { date, employeeId } = req.query;
    const conditions = [];
    const params = [];

    if (date) {
      const normalized = normalizeDateStr(date);
      if (!normalized) return res.status(400).json({ message: 'Invalid date format' });
      conditions.push('a.date = ?');
      params.push(normalized);
    }

    if (req.user.role === 'employee') {
      if (!req.user.employeeId) return res.status(200).json([]);
      conditions.push('a.employee_id = ?');
      params.push(req.user.employeeId);
    } else if (employeeId) {
      conditions.push('a.employee_id = ?');
      params.push(employeeId);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `${SELECT_ATTENDANCE} ${whereClause} ORDER BY a.date DESC, a.created_at DESC`,
      params
    );
    rows.sort((a, b) => {
      const dateA = normalizeDateStr(a.date) || '';
      const dateB = normalizeDateStr(b.date) || '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name);
    });
    res.status(200).json(rows.map(mapAttendance));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET attendance for a specific date
router.get('/date/:date', authenticate, async (req, res) => {
  try {
    const normalized = normalizeDateStr(req.params.date);
    if (!normalized) return res.status(400).json({ message: 'Invalid date format' });

    const conditions = ['a.date = ?'];
    const params = [normalized];

    if (req.user.role === 'employee') {
      if (!req.user.employeeId) return res.status(200).json([]);
      conditions.push('a.employee_id = ?');
      params.push(req.user.employeeId);
    }

    const rows = await query(`${SELECT_ATTENDANCE} WHERE ${conditions.join(' AND ')}`, params);
    rows.sort((a, b) => compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name));
    res.status(200).json(rows.map(mapAttendance));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST self check-in for today (IST)
router.post('/check-in', authenticate, async (req, res) => {
  try {
    const targetEmployeeId =
      req.user.role === 'employee' ? req.user.employeeId : req.body.employeeId;

    if (!targetEmployeeId) {
      return res.status(400).json({ message: 'Employee profile is required to check in' });
    }

    const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [targetEmployeeId]);
    const employee = empRows[0];
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const todayIst = getIndiaDateString();
    const existing = await query(
      'SELECT id FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [targetEmployeeId, todayIst]
    );
    if (existing.length) {
      return res.status(409).json({ message: 'Already checked in for today' });
    }

    const workMode = VALID_WORK_MODES.includes(req.body.workMode)
      ? req.body.workMode
      : employee.work_from_home
      ? 'WFH'
      : 'Office';

    const result = await query(
      `INSERT INTO attendance (employee_id, date, status, work_mode, check_in_time, remarks)
       VALUES (?, ?, 'Present', ?, ?, ?)`,
      [targetEmployeeId, todayIst, workMode, getIndiaTimeString(), req.body.remarks?.trim() || '']
    );

    const rows = await query(`${SELECT_ATTENDANCE} WHERE a.id = ? LIMIT 1`, [result.insertId]);
    res.status(201).json(mapAttendance(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST self check-out for today (IST)
router.post('/check-out', authenticate, async (req, res) => {
  try {
    const targetEmployeeId =
      req.user.role === 'employee' ? req.user.employeeId : req.body.employeeId;

    if (!targetEmployeeId) {
      return res.status(400).json({ message: 'Employee profile is required to check out' });
    }

    const todayIst = getIndiaDateString();
    const existing = await query(
      'SELECT * FROM attendance WHERE employee_id = ? AND date = ? LIMIT 1',
      [targetEmployeeId, todayIst]
    );
    const record = existing[0];
    if (!record) {
      return res.status(404).json({ message: 'No check-in record found for today' });
    }
    if (record.check_out_time) {
      return res.status(409).json({ message: 'Already checked out for today' });
    }

    const updatedRemarks =
      req.body.remarks !== undefined && req.body.remarks.trim()
        ? req.body.remarks.trim()
        : record.remarks;

    await query('UPDATE attendance SET check_out_time = ?, remarks = ? WHERE id = ?', [
      getIndiaTimeString(),
      updatedRemarks,
      record.id,
    ]);

    const rows = await query(`${SELECT_ATTENDANCE} WHERE a.id = ? LIMIT 1`, [record.id]);
    res.status(200).json(mapAttendance(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST mark attendance (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { employeeId, date, status, workMode, checkInTime, checkOutTime, remarks } = req.body;

    if (!employeeId || !date || !status) {
      return res.status(400).json({ message: 'Employee ID, date, and status are required' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid attendance status' });
    }
    if (workMode && !VALID_WORK_MODES.includes(workMode)) {
      return res.status(400).json({ message: 'Invalid work mode' });
    }

    const normalizedDate = normalizeDateStr(date);
    if (!normalizedDate) {
      return res.status(400).json({ message: 'Invalid date format' });
    }

    const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [employeeId]);
    if (!empRows[0]) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const result = await query(
      `INSERT INTO attendance (employee_id, date, status, work_mode, check_in_time, check_out_time, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        normalizedDate,
        status,
        workMode || (empRows[0].work_from_home ? 'WFH' : 'Office'),
        checkInTime || '',
        checkOutTime || '',
        remarks?.trim() || '',
      ]
    );

    const rows = await query(`${SELECT_ATTENDANCE} WHERE a.id = ? LIMIT 1`, [result.insertId]);
    await notifyEmployee({
      employeeId,
      dedupeKey: `attendance-marked-${employeeId}-${normalizedDate}`,
      title: `Attendance Marked: ${status}`,
      message: `Your attendance for ${normalizedDate} was marked as ${status} (${workMode || (empRows[0].work_from_home ? 'WFH' : 'Office')}).`,
      type: 'Attendance',
      link: '/my-attendance',
      excludeUserId: req.user.id,
      io: req.app.get('io'),
    });
    res.status(201).json(mapAttendance(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Attendance already marked for this employee on this date' });
    }
    res.status(500).json({ message: error.message });
  }
});

// PUT update attendance (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = await query('SELECT * FROM attendance WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    const { status, workMode, checkInTime, checkOutTime, remarks } = req.body;
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid attendance status' });
    }
    if (workMode && !VALID_WORK_MODES.includes(workMode)) {
      return res.status(400).json({ message: 'Invalid work mode' });
    }

    await query(
      `UPDATE attendance
       SET status = ?, work_mode = ?, check_in_time = ?, check_out_time = ?, remarks = ?
       WHERE id = ?`,
      [
        status !== undefined ? status : current.status,
        workMode !== undefined ? workMode : current.work_mode,
        checkInTime !== undefined ? checkInTime : current.check_in_time,
        checkOutTime !== undefined ? checkOutTime : current.check_out_time,
        remarks !== undefined ? remarks.trim() : current.remarks,
        current.id,
      ]
    );

    const rows = await query(`${SELECT_ATTENDANCE} WHERE a.id = ? LIMIT 1`, [current.id]);
    res.status(200).json(mapAttendance(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE attendance (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const result = await query('DELETE FROM attendance WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }
    res.status(200).json({ message: 'Attendance record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET attendance summary for a date (Admin only)
router.get('/summary/date/:date', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const normalized = normalizeDateStr(req.params.date);
    if (!normalized) return res.status(400).json({ message: 'Invalid date format' });

    const summary = await query(
      'SELECT status AS _id, COUNT(*) AS count FROM attendance WHERE date = ? GROUP BY status',
      [normalized]
    );
    res.status(200).json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
