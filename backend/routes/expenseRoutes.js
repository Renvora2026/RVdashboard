import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import express from 'express';
import multer from 'multer';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  toPaise,
  fromPaise,
  paiseToDecimalString,
  isPositiveAmount,
  normalizeDateString,
  normalizeMonthString,
  getIndiaDateString,
} from '../utils/money.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VALID_CATEGORIES = ['Rent', 'Software', 'Hosting', 'Marketing', 'Equipment', 'Travel', 'Other'];
const VALID_STATUSES = ['Paid', 'Pending'];
const VALID_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card'];

const RECEIPT_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR, '..', 'receipts')
  : path.resolve(__dirname, '..', 'uploads', 'receipts');

fs.mkdirSync(RECEIPT_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RECEIPT_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 12);
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(String(file.mimetype || '').toLowerCase())) {
      return cb(new Error('Only PDF, JPG, PNG, or WebP receipt files are allowed'));
    }
    cb(null, true);
  },
});

const deleteReceiptFile = (filename) => {
  if (!filename) return;
  const fullPath = path.join(RECEIPT_DIR, path.basename(filename));
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore file removal failures
    }
  }
};

const mapExpense = (row) => ({
  _id: String(row.id),
  id: row.id,
  title: row.title,
  category: row.category,
  amount: fromPaise(toPaise(row.amount)),
  expenseDate: row.expense_date,
  paidDate: row.paid_date || null,
  status: row.status,
  paymentMethod: row.payment_method,
  notes: row.notes || '',
  receipt: row.receipt_path
    ? {
        name: row.receipt_name,
        mime: row.receipt_mime,
        size: Number(row.receipt_size || 0),
        isImage: String(row.receipt_mime || '').startsWith('image/'),
      }
    : null,
  createdByName: row.creator_name || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

// Protect all expense APIs so only admins can access them
router.use(authenticate, requireRole('admin'));

// GET /api/expenses — list expenses with optional month, category, status filters
router.get('/', async (req, res) => {
  try {
    const { month, category, status } = req.query;
    const conditions = [];
    const params = [];

    if (month && month !== 'all') {
      const normalizedMonth = normalizeMonthString(month);
      if (!normalizedMonth) {
        return res.status(400).json({ message: 'Valid month (YYYY-MM) is required' });
      }
      // Match paid expenses by paid_date month (fallback expense_date), pending by expense_date month
      conditions.push(
        "DATE_FORMAT(COALESCE(CASE WHEN e.status = 'Paid' THEN e.paid_date ELSE NULL END, e.expense_date), '%Y-%m') = ?"
      );
      params.push(normalizedMonth);
    }

    if (category && category !== 'All') {
      if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: 'Invalid expense category' });
      }
      conditions.push('e.category = ?');
      params.push(category);
    }

    if (status && status !== 'All') {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({ message: 'Invalid expense status' });
      }
      conditions.push('e.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await query(
      `SELECT e.*, u.name AS creator_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by
       ${whereClause}
       ORDER BY e.expense_date DESC, e.id DESC`,
      params
    );

    // Compute totals strictly in integer paise on the server
    let paidPaise = 0;
    let pendingPaise = 0;
    let paidCount = 0;
    let pendingCount = 0;

    for (const r of rows) {
      const p = toPaise(r.amount);
      if (r.status === 'Paid') {
        paidPaise += p;
        paidCount += 1;
      } else {
        pendingPaise += p;
        pendingCount += 1;
      }
    }

    res.status(200).json({
      expenses: rows.map(mapExpense),
      summary: {
        totalAmount: fromPaise(paidPaise + pendingPaise),
        paidAmount: fromPaise(paidPaise),
        pendingAmount: fromPaise(pendingPaise),
        paidCount,
        pendingCount,
        totalCount: rows.length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/expenses/:id/receipt — download/preview uploaded receipt (admin only)
router.get('/:id/receipt', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [req.params.id]);
    const exp = rows[0];
    if (!exp || !exp.receipt_path) {
      return res.status(404).json({ message: 'Receipt not found' });
    }

    const fullPath = path.join(RECEIPT_DIR, path.basename(exp.receipt_path));
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'Receipt file is missing on server' });
    }

    const inline = req.query.inline === '1';
    res.setHeader('Content-Type', exp.receipt_mime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(exp.receipt_name || 'receipt')}"`
    );
    res.sendFile(fullPath);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/expenses — create expense with optional receipt upload
router.post('/', upload.single('receipt'), async (req, res) => {
  try {
    const {
      title,
      category = 'Other',
      amount,
      expenseDate,
      paidDate,
      status = 'Pending',
      paymentMethod = 'Bank Transfer',
      notes = '',
    } = req.body;

    if (!title?.trim()) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Expense title is required' });
    }
    if (!VALID_CATEGORIES.includes(category)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid expense category' });
    }
    if (!isPositiveAmount(amount)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Amount must be greater than 0' });
    }
    const normalizedExpenseDate = normalizeDateString(expenseDate) || getIndiaDateString();
    if (!VALID_STATUSES.includes(status)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid expense status' });
    }
    if (!VALID_METHODS.includes(paymentMethod)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    const amountPaise = toPaise(amount);
    const resolvedPaidDate =
      status === 'Paid' ? normalizeDateString(paidDate) || normalizedExpenseDate : null;

    const result = await query(
      `INSERT INTO expenses
       (title, category, amount, expense_date, paid_date, status, payment_method, notes,
        receipt_name, receipt_path, receipt_mime, receipt_size, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        category,
        paiseToDecimalString(amountPaise),
        normalizedExpenseDate,
        resolvedPaidDate,
        status,
        paymentMethod,
        String(notes || '').trim(),
        req.file ? req.file.originalname : '',
        req.file ? req.file.filename : '',
        req.file ? req.file.mimetype : '',
        req.file ? req.file.size : 0,
        req.user.id,
      ]
    );

    const rows = await query(
      `SELECT e.*, u.name AS creator_name
       FROM expenses e LEFT JOIN users u ON u.id = e.created_by
       WHERE e.id = ? LIMIT 1`,
      [result.insertId]
    );
    res.status(201).json(mapExpense(rows[0]));
  } catch (error) {
    if (req.file) deleteReceiptFile(req.file.filename);
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/expenses/:id — update expense (optionally replace or remove receipt)
router.put('/:id', upload.single('receipt'), async (req, res) => {
  try {
    const existingRows = await query('SELECT * FROM expenses WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existingRows[0];
    if (!current) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(404).json({ message: 'Expense not found' });
    }

    const {
      title,
      category,
      amount,
      expenseDate,
      paidDate,
      status,
      paymentMethod,
      notes,
      removeReceipt,
    } = req.body;

    const nextTitle = title !== undefined ? String(title).trim() : current.title;
    if (!nextTitle) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Expense title cannot be empty' });
    }

    const nextCategory = category !== undefined ? category : current.category;
    if (!VALID_CATEGORIES.includes(nextCategory)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid expense category' });
    }

    const nextAmountPaise = amount !== undefined ? toPaise(amount) : toPaise(current.amount);
    if (!Number.isFinite(nextAmountPaise) || nextAmountPaise <= 0) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Amount must be greater than 0' });
    }

    const nextExpenseDate =
      expenseDate !== undefined
        ? normalizeDateString(expenseDate) || current.expense_date
        : current.expense_date;

    const nextStatus = status !== undefined ? status : current.status;
    if (!VALID_STATUSES.includes(nextStatus)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid expense status' });
    }

    const nextMethod = paymentMethod !== undefined ? paymentMethod : current.payment_method;
    if (!VALID_METHODS.includes(nextMethod)) {
      if (req.file) deleteReceiptFile(req.file.filename);
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    // Store paid_date when Paid; clear paid_date when reverted to Pending
    let nextPaidDate = null;
    if (nextStatus === 'Paid') {
      if (paidDate !== undefined && paidDate !== '') {
        nextPaidDate = normalizeDateString(paidDate) || nextExpenseDate;
      } else {
        nextPaidDate = current.paid_date || nextExpenseDate;
      }
    }

    let nextReceiptName = current.receipt_name;
    let nextReceiptPath = current.receipt_path;
    let nextReceiptMime = current.receipt_mime;
    let nextReceiptSize = current.receipt_size;

    if (req.file) {
      if (current.receipt_path) deleteReceiptFile(current.receipt_path);
      nextReceiptName = req.file.originalname;
      nextReceiptPath = req.file.filename;
      nextReceiptMime = req.file.mimetype;
      nextReceiptSize = req.file.size;
    } else if (removeReceipt === 'true' || removeReceipt === true) {
      if (current.receipt_path) deleteReceiptFile(current.receipt_path);
      nextReceiptName = '';
      nextReceiptPath = '';
      nextReceiptMime = '';
      nextReceiptSize = 0;
    }

    await query(
      `UPDATE expenses
       SET title = ?, category = ?, amount = ?, expense_date = ?, paid_date = ?,
           status = ?, payment_method = ?, notes = ?,
           receipt_name = ?, receipt_path = ?, receipt_mime = ?, receipt_size = ?
       WHERE id = ?`,
      [
        nextTitle,
        nextCategory,
        paiseToDecimalString(nextAmountPaise),
        nextExpenseDate,
        nextPaidDate,
        nextStatus,
        nextMethod,
        notes !== undefined ? String(notes || '').trim() : current.notes,
        nextReceiptName,
        nextReceiptPath,
        nextReceiptMime,
        nextReceiptSize,
        current.id,
      ]
    );

    const rows = await query(
      `SELECT e.*, u.name AS creator_name
       FROM expenses e LEFT JOIN users u ON u.id = e.created_by
       WHERE e.id = ? LIMIT 1`,
      [current.id]
    );
    res.status(200).json(mapExpense(rows[0]));
  } catch (error) {
    if (req.file) deleteReceiptFile(req.file.filename);
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/expenses/:id — delete expense and its receipt file
router.delete('/:id', async (req, res) => {
  try {
    const existingRows = await query('SELECT receipt_path FROM expenses WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (!existingRows[0]) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    await query('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    if (existingRows[0].receipt_path) {
      deleteReceiptFile(existingRows[0].receipt_path);
    }

    res.status(200).json({ message: 'Expense deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
