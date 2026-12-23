import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { compareEmployeeCodes } from '../utils/sorting.js';
import { notifyEmployee } from '../utils/notifications.js';

const router = express.Router();

const VALID_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque'];
const VALID_STATUSES = ['Pending', 'Paid'];

const getIndiaDateString = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const mapPayment = (row) => ({
  _id: String(row.id),
  id: row.id,
  employeeId: {
    _id: String(row.employee_id),
    name: row.emp_name,
    email: row.emp_email,
    department: row.emp_department,
    role: row.emp_role,
    employeeCode: row.emp_code || '',
  },
  paymentMonth: row.payment_month,
  baseSalary: Number(row.base_salary || 0),
  bonus: Number(row.bonus || 0),
  deductions: Number(row.deductions || 0),
  netAmount: Number(row.net_amount || 0),
  status: row.status,
  paymentDate: row.payment_date || null,
  paymentMethod: row.payment_method,
  transactionRef: row.transaction_ref || '',
  notes: row.notes || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const SELECT_PAYMENTS = `
  SELECT mp.*, e.name AS emp_name, e.email AS emp_email,
         e.department AS emp_department, e.role AS emp_role, e.employee_code AS emp_code
  FROM monthly_payments mp
  JOIN employees e ON e.id = mp.employee_id
`;

// GET monthly payments (Admin only)
router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { month, status, employeeId } = req.query;
    const conditions = [];
    const params = [];

    if (month) {
      conditions.push('mp.payment_month = ?');
      params.push(month);
    }
    if (status && VALID_STATUSES.includes(status)) {
      conditions.push('mp.status = ?');
      params.push(status);
    }
    if (employeeId) {
      conditions.push('mp.employee_id = ?');
      params.push(employeeId);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `${SELECT_PAYMENTS} ${whereClause} ORDER BY mp.payment_month DESC, e.name ASC`,
      params
    );
    rows.sort((a, b) => {
      if (a.payment_month !== b.payment_month) {
        return String(b.payment_month || '').localeCompare(String(a.payment_month || ''));
      }
      return compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name);
    });

    const payments = rows.map(mapPayment);
    const summary = payments.reduce(
      (acc, p) => {
        acc.totalBase += p.baseSalary;
        acc.totalBonus += p.bonus;
        acc.totalDeductions += p.deductions;
        acc.totalNet += p.netAmount;
        if (p.status === 'Paid') {
          acc.paidAmount += p.netAmount;
          acc.paidCount += 1;
        } else {
          acc.pendingAmount += p.netAmount;
          acc.pendingCount += 1;
        }
        return acc;
      },
      {
        totalBase: 0,
        totalBonus: 0,
        totalDeductions: 0,
        totalNet: 0,
        paidAmount: 0,
        pendingAmount: 0,
        paidCount: 0,
        pendingCount: 0,
      }
    );

    res.status(200).json({ payments, summary });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST generate monthly payroll entries for all active employees (Admin only)
router.post('/generate', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const paymentMonth = req.body.paymentMonth || getIndiaDateString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(paymentMonth)) {
      return res.status(400).json({ message: 'Valid paymentMonth (YYYY-MM) is required' });
    }

    const activeEmployees = await query("SELECT id, salary FROM employees WHERE status = 'active'");
    let createdCount = 0;

    for (const emp of activeEmployees) {
      const existing = await query(
        'SELECT id FROM monthly_payments WHERE employee_id = ? AND payment_month = ? LIMIT 1',
        [emp.id, paymentMonth]
      );
      if (!existing.length) {
        const base = Number(emp.salary || 0);
        await query(
          `INSERT INTO monthly_payments (employee_id, payment_month, base_salary, bonus, deductions, net_amount, status)
           VALUES (?, ?, ?, 0, 0, ?, 'Pending')`,
          [emp.id, paymentMonth, base, base]
        );
        createdCount += 1;
      }
    }

    const rows = await query(
      `${SELECT_PAYMENTS} WHERE mp.payment_month = ? ORDER BY e.name ASC`,
      [paymentMonth]
    );
    rows.sort((a, b) => compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name));
    res.status(201).json({
      message: `Generated ${createdCount} payroll record(s) for ${paymentMonth}`,
      createdCount,
      payments: rows.map(mapPayment),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST create a single monthly payment record (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      employeeId,
      paymentMonth,
      baseSalary,
      bonus = 0,
      deductions = 0,
      status = 'Pending',
      paymentDate,
      paymentMethod = 'Bank Transfer',
      transactionRef = '',
      notes = '',
    } = req.body;

    if (!employeeId || !paymentMonth || !/^\d{4}-\d{2}$/.test(paymentMonth)) {
      return res.status(400).json({ message: 'Employee and valid paymentMonth (YYYY-MM) are required' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid payment status' });
    }
    if (!VALID_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    const empRows = await query('SELECT id, salary FROM employees WHERE id = ? LIMIT 1', [employeeId]);
    if (!empRows[0]) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const base = baseSalary !== undefined ? Number(baseSalary) : Number(empRows[0].salary || 0);
    const bonusNum = Number(bonus) || 0;
    const deductNum = Number(deductions) || 0;
    const netAmount = Math.max(0, base + bonusNum - deductNum);
    const resolvedDate =
      status === 'Paid' ? paymentDate || getIndiaDateString() : paymentDate || null;

    const result = await query(
      `INSERT INTO monthly_payments
       (employee_id, payment_month, base_salary, bonus, deductions, net_amount, status, payment_date, payment_method, transaction_ref, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        paymentMonth,
        base,
        bonusNum,
        deductNum,
        netAmount,
        status,
        resolvedDate,
        paymentMethod,
        transactionRef.trim(),
        notes.trim(),
      ]
    );

    const rows = await query(`${SELECT_PAYMENTS} WHERE mp.id = ? LIMIT 1`, [result.insertId]);
    res.status(201).json(mapPayment(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Payment record already exists for this employee and month' });
    }
    res.status(500).json({ message: error.message });
  }
});

// PUT update monthly payment (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = await query('SELECT * FROM monthly_payments WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Payment record not found' });
    }

    const {
      baseSalary,
      bonus,
      deductions,
      status,
      paymentDate,
      paymentMethod,
      transactionRef,
      notes,
    } = req.body;

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid payment status' });
    }
    if (paymentMethod && !VALID_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    const nextBase = baseSalary !== undefined ? Number(baseSalary) : Number(current.base_salary);
    const nextBonus = bonus !== undefined ? Number(bonus) : Number(current.bonus);
    const nextDeductions = deductions !== undefined ? Number(deductions) : Number(current.deductions);
    const nextNet = Math.max(0, nextBase + nextBonus - nextDeductions);
    const nextStatus = status !== undefined ? status : current.status;
    const nextDate =
      paymentDate !== undefined
        ? paymentDate || null
        : nextStatus === 'Paid' && !current.payment_date
        ? getIndiaDateString()
        : current.payment_date;

    await query(
      `UPDATE monthly_payments
       SET base_salary = ?, bonus = ?, deductions = ?, net_amount = ?,
           status = ?, payment_date = ?, payment_method = ?, transaction_ref = ?, notes = ?
       WHERE id = ?`,
      [
        nextBase,
        nextBonus,
        nextDeductions,
        nextNet,
        nextStatus,
        nextDate,
        paymentMethod !== undefined ? paymentMethod : current.payment_method,
        transactionRef !== undefined ? transactionRef.trim() : current.transaction_ref,
        notes !== undefined ? notes.trim() : current.notes,
        current.id,
      ]
    );

    const rows = await query(`${SELECT_PAYMENTS} WHERE mp.id = ? LIMIT 1`, [current.id]);
    const updatedPayment = rows[0];
    if (nextStatus === 'Paid' && current.status !== 'Paid') {
      await notifyEmployee({
        employeeId: updatedPayment.employee_id,
        dedupeKey: `payment-paid-${updatedPayment.id}`,
        title: `Payment Credited (${updatedPayment.payment_month})`,
        message: `Your payout of ₹${Number(updatedPayment.net_amount || 0).toLocaleString('en-IN')} for ${updatedPayment.payment_month} has been marked Paid.`,
        type: 'Payment',
        link: '',
        io: req.app.get('io'),
      });
    }
    res.status(200).json(mapPayment(updatedPayment));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE monthly payment (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const result = await query('DELETE FROM monthly_payments WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Payment record not found' });
    }
    res.status(200).json({ message: 'Payment record deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
