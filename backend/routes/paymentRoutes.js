import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { compareEmployeeCodes } from '../utils/sorting.js';
import { notifyEmployee } from '../utils/notifications.js';
import {
  toPaise,
  fromPaise,
  paiseToDecimalString,
  isNonNegativeAmount,
  getIndiaDateString,
  normalizeDateString,
} from '../utils/money.js';

const router = express.Router();

const VALID_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque'];
const VALID_STATUSES = ['Pending', 'Paid'];

// Compute Net Payable in integer paise so it is exact and never negative
const computeNetPaise = (basePaise, bonusPaise, deductPaise) =>
  Math.max(0, basePaise + bonusPaise - deductPaise);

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
    // Calculate payroll summary strictly in integer paise
    let totalBasePaise = 0;
    let totalBonusPaise = 0;
    let totalDeductionsPaise = 0;
    let totalNetPaise = 0;
    let paidPaise = 0;
    let pendingPaise = 0;
    let paidCount = 0;
    let pendingCount = 0;

    for (const p of payments) {
      const baseP = toPaise(p.baseSalary);
      const bonusP = toPaise(p.bonus);
      const dedP = toPaise(p.deductions);
      const netP = toPaise(p.netAmount);
      totalBasePaise += baseP;
      totalBonusPaise += bonusP;
      totalDeductionsPaise += dedP;
      totalNetPaise += netP;
      if (p.status === 'Paid') {
        paidPaise += netP;
        paidCount += 1;
      } else {
        pendingPaise += netP;
        pendingCount += 1;
      }
    }

    const summary = {
      totalBase: fromPaise(totalBasePaise),
      totalBonus: fromPaise(totalBonusPaise),
      totalDeductions: fromPaise(totalDeductionsPaise),
      totalNet: fromPaise(totalNetPaise),
      paidAmount: fromPaise(paidPaise),
      pendingAmount: fromPaise(pendingPaise),
      paidCount,
      pendingCount,
    };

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

    const activeEmployees = await query(
      "SELECT id, employee_code, name, salary FROM employees WHERE status = 'active'"
    );
    let createdCount = 0;
    let skippedCount = 0;
    const warnings = [];

    for (const emp of activeEmployees) {
      const existing = await query(
        'SELECT id FROM monthly_payments WHERE employee_id = ? AND payment_month = ? LIMIT 1',
        [emp.id, paymentMonth]
      );
      if (existing.length) {
        skippedCount += 1;
        continue;
      }

      const rawSalary = emp.salary;
      const basePaise = toPaise(rawSalary);
      const safeBasePaise = Number.isFinite(basePaise) && basePaise >= 0 ? basePaise : 0;

      // Warn and skip if the active employee profile has no salary set (or 0) — never insert a silent 0 entry
      if (rawSalary === null || rawSalary === undefined || rawSalary === '' || safeBasePaise === 0) {
        warnings.push(
          `${emp.employee_code ? `${emp.employee_code} · ` : ''}${emp.name} has no salary set in their profile — skipped.`
        );
        skippedCount += 1;
        continue;
      }

      const baseStr = paiseToDecimalString(safeBasePaise);
      const insertRes = await query(
        `INSERT IGNORE INTO monthly_payments (employee_id, payment_month, base_salary, bonus, deductions, net_amount, status)
         VALUES (?, ?, ?, 0.00, 0.00, ?, 'Pending')`,
        [emp.id, paymentMonth, baseStr, baseStr]
      );
      if (insertRes.affectedRows > 0) createdCount += 1;
      else skippedCount += 1;
    }

    const rows = await query(
      `${SELECT_PAYMENTS} WHERE mp.payment_month = ? ORDER BY e.name ASC`,
      [paymentMonth]
    );
    rows.sort((a, b) => compareEmployeeCodes(a.emp_code, b.emp_code, a.emp_name, b.emp_name));
    res.status(201).json({
      message: `Generated ${createdCount} payroll record(s) for ${paymentMonth}${
        skippedCount ? ` (${skippedCount} already existed and were kept unchanged)` : ''
      }.`,
      createdCount,
      skippedCount,
      warnings,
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

    const baseInput = baseSalary !== undefined ? baseSalary : empRows[0].salary || 0;
    if (!isNonNegativeAmount(baseInput) || !isNonNegativeAmount(bonus) || !isNonNegativeAmount(deductions)) {
      return res.status(400).json({ message: 'Base salary, bonus, and deductions must be non-negative amounts' });
    }

    const basePaise = toPaise(baseInput);
    const bonusPaise = toPaise(bonus);
    const deductPaise = toPaise(deductions);
    if (deductPaise > basePaise + bonusPaise) {
      return res.status(400).json({
        message: 'Deductions cannot exceed Base Salary + Bonus.',
      });
    }
    const netPaise = computeNetPaise(basePaise, bonusPaise, deductPaise);

    let resolvedDate = null;
    if (status === 'Paid') {
      resolvedDate = normalizeDateString(paymentDate);
      if (!resolvedDate) {
        return res.status(400).json({
          message: 'Payment date is required when status is Paid.',
        });
      }
    }

    const result = await query(
      `INSERT INTO monthly_payments
       (employee_id, payment_month, base_salary, bonus, deductions, net_amount, status, payment_date, payment_method, transaction_ref, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        paymentMonth,
        paiseToDecimalString(basePaise),
        paiseToDecimalString(bonusPaise),
        paiseToDecimalString(deductPaise),
        paiseToDecimalString(netPaise),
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

    const nextBaseInput = baseSalary !== undefined ? baseSalary : current.base_salary;
    const nextBonusInput = bonus !== undefined ? bonus : current.bonus;
    const nextDeductionsInput = deductions !== undefined ? deductions : current.deductions;

    if (
      !isNonNegativeAmount(nextBaseInput) ||
      !isNonNegativeAmount(nextBonusInput) ||
      !isNonNegativeAmount(nextDeductionsInput)
    ) {
      return res.status(400).json({ message: 'Base salary, bonus, and deductions must be non-negative amounts' });
    }

    const nextBasePaise = toPaise(nextBaseInput);
    const nextBonusPaise = toPaise(nextBonusInput);
    const nextDeductPaise = toPaise(nextDeductionsInput);
    if (nextDeductPaise > nextBasePaise + nextBonusPaise) {
      return res.status(400).json({
        message: 'Deductions cannot exceed Base Salary + Bonus.',
      });
    }
    const nextNetPaise = computeNetPaise(nextBasePaise, nextBonusPaise, nextDeductPaise);
    const nextStatus = status !== undefined ? status : current.status;
    // Require a valid payment_date when Paid; clear payment_date if reverted to Pending
    let nextDate = null;
    if (nextStatus === 'Paid') {
      nextDate =
        paymentDate !== undefined
          ? normalizeDateString(paymentDate)
          : normalizeDateString(current.payment_date);
      if (!nextDate) {
        return res.status(400).json({
          message: 'Payment date is required when status is Paid.',
        });
      }
    }

    await query(
      `UPDATE monthly_payments
       SET base_salary = ?, bonus = ?, deductions = ?, net_amount = ?,
           status = ?, payment_date = ?, payment_method = ?, transaction_ref = ?, notes = ?
       WHERE id = ?`,
      [
        paiseToDecimalString(nextBasePaise),
        paiseToDecimalString(nextBonusPaise),
        paiseToDecimalString(nextDeductPaise),
        paiseToDecimalString(nextNetPaise),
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
