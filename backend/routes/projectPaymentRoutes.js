import express from 'express';
import { getPool, query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  toPaise,
  fromPaise,
  paiseToDecimalString,
  isPositiveAmount,
  isNonNegativeAmount,
  getIndiaDateString,
  normalizeDateString,
  normalizeMonthString,
} from '../utils/money.js';

const router = express.Router();

const VALID_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card'];

const isAdvanceMilestone = (milestone) =>
  Boolean(milestone?.is_advance ?? milestone?.isAdvance) ||
  String(milestone?.name || '').trim().toLowerCase() === 'advance';

// Pure, testable computation helper (exact integer paise; Overdue overrides Partially Paid)
export const computeProjectPaymentState = (project, milestoneRows = [], paymentRows = [], todayStr = getIndiaDateString()) => {
  const contractPaise = toPaise(project.costing ?? project.contractValue ?? 0);

  // Sum payments per milestone in integer paise
  const paidByMilestone = new Map();
  let totalReceivedPaise = 0;

  const sortedPayments = [...paymentRows].sort((a, b) => {
    const da = normalizeDateString(a.payment_date || a.paymentDate) || '';
    const db = normalizeDateString(b.payment_date || b.paymentDate) || '';
    if (da !== db) return db.localeCompare(da);
    return Number(b.id || 0) - Number(a.id || 0);
  });

  for (const pay of sortedPayments) {
    const p = toPaise(pay.amount);
    totalReceivedPaise += p;
    const mid = String(pay.milestone_id ?? pay.milestoneId);
    paidByMilestone.set(mid, (paidByMilestone.get(mid) || 0) + p);
  }

  let advanceReceivedPaise = 0;
  let overduePaise = 0;
  let dueTodayPaise = 0;
  let upcomingPaise = 0;
  let scheduledTotalPaise = 0;
  let nextDueDate = null;

  const milestones = [...milestoneRows]
    .sort((a, b) => {
      const sa = Number(a.sort_order ?? a.sortOrder ?? 0);
      const sb = Number(b.sort_order ?? b.sortOrder ?? 0);
      if (sa !== sb) return sa - sb;
      const da = normalizeDateString(a.due_date || a.dueDate) || '';
      const db = normalizeDateString(b.due_date || b.dueDate) || '';
      return da.localeCompare(db) || Number(a.id || 0) - Number(b.id || 0);
    })
    .map((m) => {
      const mid = String(m.id);
      const amountPaise = toPaise(m.amount);
      const receivedPaise = paidByMilestone.get(mid) || 0;
      const remainingPaise = Math.max(0, amountPaise - receivedPaise);
      const dueDate = normalizeDateString(m.due_date || m.dueDate) || '';
      const advanceFlag = isAdvanceMilestone(m);

      scheduledTotalPaise += amountPaise;
      if (advanceFlag) {
        advanceReceivedPaise += receivedPaise;
      }

      // Milestone status priority: Paid > Overdue > Due Today > Partially Paid > Upcoming
      let status = 'Upcoming';
      if (amountPaise > 0 && receivedPaise >= amountPaise) {
        status = 'Paid';
      } else if (dueDate && dueDate < todayStr) {
        status = 'Overdue';
      } else if (dueDate && dueDate === todayStr) {
        status = 'Due Today';
      } else if (receivedPaise > 0) {
        status = 'Partially Paid';
      }

      if (remainingPaise > 0) {
        if (dueDate && dueDate < todayStr) {
          overduePaise += remainingPaise;
        } else {
          if (dueDate && dueDate === todayStr) {
            dueTodayPaise += remainingPaise;
          }
          upcomingPaise += remainingPaise;
        }
        if (dueDate && (!nextDueDate || dueDate < nextDueDate)) {
          nextDueDate = dueDate;
        }
      }

      return {
        _id: mid,
        id: m.id,
        projectId: String(m.project_id ?? m.projectId ?? project.id),
        name: m.name,
        amount: fromPaise(amountPaise),
        receivedAmount: fromPaise(receivedPaise),
        remainingAmount: fromPaise(remainingPaise),
        dueDate,
        sortOrder: Number(m.sort_order ?? m.sortOrder ?? 0),
        isAdvance: advanceFlag,
        status,
      };
    });

  const milestoneNameMap = new Map(milestones.map((m) => [m._id, m.name]));

  const payments = sortedPayments.map((pay) => ({
    _id: String(pay.id),
    id: pay.id,
    receiptNo: pay.receipt_no || pay.receiptNo || '',
    projectId: String(pay.project_id ?? pay.projectId ?? project.id),
    projectName: project.name,
    clientName: project.client_name || project.clientName || '',
    milestoneId: String(pay.milestone_id ?? pay.milestoneId),
    milestoneName: milestoneNameMap.get(String(pay.milestone_id ?? pay.milestoneId)) || 'Milestone',
    amount: fromPaise(toPaise(pay.amount)),
    paymentDate: normalizeDateString(pay.payment_date || pay.paymentDate),
    paymentMethod: pay.payment_method || pay.paymentMethod || 'Bank Transfer',
    transactionRef: pay.transaction_ref || pay.transactionRef || '',
    notes: pay.notes || '',
    createdByName: pay.creator_name || '',
    createdAt: pay.created_at || null,
  }));

  const outstandingPaise = Math.max(0, contractPaise - totalReceivedPaise);

  let status = 'Upcoming';
  if (contractPaise > 0 && totalReceivedPaise >= contractPaise) {
    status = 'Paid';
  } else if (overduePaise > 0) {
    status = 'Overdue';
  } else if (dueTodayPaise > 0) {
    status = 'Due Today';
  } else if (totalReceivedPaise > 0) {
    status = 'Partially Paid';
  } else if (milestones.length === 0) {
    status = 'No Schedule';
  }

  return {
    _id: String(project.id),
    id: project.id,
    name: project.name,
    clientName: project.client_name || project.clientName || '',
    projectStatus: project.status || 'Planned',
    contractValue: fromPaise(contractPaise),
    scheduledTotal: fromPaise(scheduledTotalPaise),
    scheduleMatchesContract: scheduledTotalPaise === contractPaise,
    advanceReceived: fromPaise(advanceReceivedPaise),
    totalReceived: fromPaise(totalReceivedPaise),
    outstandingBalance: fromPaise(outstandingPaise),
    overdueAmount: fromPaise(overduePaise),
    dueTodayAmount: fromPaise(dueTodayPaise),
    upcomingAmount: fromPaise(upcomingPaise),
    nextDueDate,
    status,
    milestones,
    payments,
    paymentCount: payments.length,
  };
};

const generateReceiptNumber = async (conn, paymentDateStr) => {
  const year = (paymentDateStr || getIndiaDateString()).slice(0, 4);
  const prefix = `RVP-${year}-`;
  const [rows] = await conn.query(
    'SELECT receipt_no FROM project_payments WHERE receipt_no LIKE ? ORDER BY id DESC LIMIT 100',
    [`${prefix}%`]
  );
  let maxNum = 0;
  const pattern = new RegExp(`^RVP-${year}-(\\d+)$`);
  for (const r of rows) {
    const m = String(r.receipt_no || '').match(pattern);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
};

const loadAllProjectPayments = async (onlyProjectId = null) => {
  const projSql = onlyProjectId
    ? 'SELECT id, name, client_name, costing, status, start_date, end_date FROM projects WHERE id = ? LIMIT 1'
    : 'SELECT id, name, client_name, costing, status, start_date, end_date FROM projects ORDER BY created_at DESC, id DESC';
  const projects = await query(projSql, onlyProjectId ? [onlyProjectId] : []);
  if (!projects.length) return [];

  const projectIds = projects.map((p) => p.id);
  const placeholders = projectIds.map(() => '?').join(',');

  const [milestoneRows, paymentRows] = await Promise.all([
    query(
      `SELECT * FROM project_milestones WHERE project_id IN (${placeholders}) ORDER BY sort_order ASC, due_date ASC, id ASC`,
      projectIds
    ),
    query(
      `SELECT pp.*, u.name AS creator_name
       FROM project_payments pp
       LEFT JOIN users u ON u.id = pp.created_by
       WHERE pp.project_id IN (${placeholders})
       ORDER BY pp.payment_date DESC, pp.id DESC`,
      projectIds
    ),
  ]);

  const milestonesByProject = new Map();
  for (const m of milestoneRows) {
    if (!milestonesByProject.has(m.project_id)) milestonesByProject.set(m.project_id, []);
    milestonesByProject.get(m.project_id).push(m);
  }
  const paymentsByProject = new Map();
  for (const p of paymentRows) {
    if (!paymentsByProject.has(p.project_id)) paymentsByProject.set(p.project_id, []);
    paymentsByProject.get(p.project_id).push(p);
  }

  const todayStr = getIndiaDateString();
  return projects.map((proj) =>
    computeProjectPaymentState(
      proj,
      milestonesByProject.get(proj.id) || [],
      paymentsByProject.get(proj.id) || [],
      todayStr
    )
  );
};

// Protect all project payment APIs so only admins can access them
router.use(authenticate, requireRole('admin'));

// GET /api/project-payments — list all projects with payment rollup, filters, and summary cards
router.get('/', async (req, res) => {
  try {
    const { search, client, status, month } = req.query;
    const allItems = await loadAllProjectPayments();

    const clients = Array.from(
      new Set(allItems.map((p) => p.clientName).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    let filtered = allItems;

    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter((p) =>
        [p.name, p.clientName].some((v) => String(v || '').toLowerCase().includes(q))
      );
    }

    if (client && client !== 'All') {
      filtered = filtered.filter((p) => p.clientName === client);
    }

    if (status && status !== 'All') {
      filtered = filtered.filter((p) => p.status === status);
    }

    if (month && month !== 'all') {
      const normalizedMonth = normalizeMonthString(month);
      if (!normalizedMonth) {
        return res.status(400).json({ message: 'Valid month (YYYY-MM) is required' });
      }
      // Show projects that have a milestone due OR a payment received in the selected month
      filtered = filtered.filter(
        (p) =>
          p.milestones.some((m) => String(m.dueDate || '').startsWith(`${normalizedMonth}-`)) ||
          p.payments.some((pay) => String(pay.paymentDate || '').startsWith(`${normalizedMonth}-`))
      );
    }

    // Compute summary cards on the server in exact integer paise
    let totalContractPaise = 0;
    let totalReceivedPaise = 0;
    let totalOutstandingPaise = 0;
    let totalOverduePaise = 0;
    let totalUpcomingPaise = 0;

    for (const item of filtered) {
      totalContractPaise += toPaise(item.contractValue);
      totalReceivedPaise += toPaise(item.totalReceived);
      totalOutstandingPaise += toPaise(item.outstandingBalance);
      totalOverduePaise += toPaise(item.overdueAmount);
      totalUpcomingPaise += toPaise(item.upcomingAmount);
    }

    res.status(200).json({
      projects: filtered,
      clients,
      summary: {
        totalContractValue: fromPaise(totalContractPaise),
        totalReceived: fromPaise(totalReceivedPaise),
        outstandingBalance: fromPaise(totalOutstandingPaise),
        overdueAmount: fromPaise(totalOverduePaise),
        upcomingAmount: fromPaise(totalUpcomingPaise),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/project-payments/:projectId — single project schedule + payment history
router.get('/:projectId', async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!projectId) return res.status(400).json({ message: 'Invalid project ID' });
    const [item] = await loadAllProjectPayments(projectId);
    if (!item) return res.status(404).json({ message: 'Project not found' });
    res.status(200).json(item);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/project-payments/:projectId/schedule — save Contract Value, Client Name & Milestones
router.put('/:projectId/schedule', async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const projectId = Number(req.params.projectId);
    if (!projectId) return res.status(400).json({ message: 'Invalid project ID' });

    const [projectRows] = await conn.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [projectId]);
    const project = projectRows[0];
    if (!project) return res.status(404).json({ message: 'Project not found' });

    const nextClientName =
      req.body.clientName !== undefined
        ? String(req.body.clientName || '').trim()
        : String(project.client_name || '').trim();
    if (!nextClientName) {
      return res.status(400).json({ message: 'Client name is required.' });
    }
    const nextContractPaise =
      req.body.contractValue !== undefined ? toPaise(req.body.contractValue) : toPaise(project.costing);

    if (!Number.isFinite(nextContractPaise) || nextContractPaise < 0) {
      return res.status(400).json({ message: 'Contract value must be a valid non-negative amount' });
    }

    const rawMilestones = Array.isArray(req.body.milestones) ? req.body.milestones : [];
    if (!rawMilestones.length) {
      return res.status(400).json({ message: 'Add at least one payment milestone' });
    }

    const validatedMilestones = [];
    let sumPaise = 0;

    for (let i = 0; i < rawMilestones.length; i += 1) {
      const m = rawMilestones[i];
      const name = String(m.name || '').trim();
      const amtPaise = toPaise(m.amount);
      const dueDate = normalizeDateString(m.dueDate);

      if (!name) {
        return res.status(400).json({ message: `Milestone #${i + 1} name is required` });
      }
      if (!Number.isFinite(amtPaise) || amtPaise <= 0) {
        return res.status(400).json({ message: `Milestone "${name}" amount must be greater than 0` });
      }
      if (!dueDate) {
        return res.status(400).json({ message: `Milestone "${name}" requires a valid due date` });
      }

      sumPaise += amtPaise;
      validatedMilestones.push({
        id: m.id ? Number(m.id) : null,
        name,
        amountPaise: amtPaise,
        dueDate,
        sortOrder: i,
        isAdvance: Boolean(m.isAdvance) || name.toLowerCase() === 'advance' ? 1 : 0,
      });
    }

    // Rule: Milestone amounts must add up EXACTLY to Contract Value
    if (sumPaise !== nextContractPaise) {
      const diff = fromPaise(Math.abs(sumPaise - nextContractPaise));
      const hint = sumPaise > nextContractPaise ? `over by ₹${diff}` : `short by ₹${diff}`;
      return res.status(400).json({
        message: `Milestone amounts (₹${fromPaise(sumPaise).toLocaleString('en-IN')}) must add up to Contract Value (₹${fromPaise(nextContractPaise).toLocaleString('en-IN')}) — currently ${hint}.`,
      });
    }

    const [existingMilestones] = await conn.query(
      'SELECT id FROM project_milestones WHERE project_id = ?',
      [projectId]
    );
    const existingIds = new Set(existingMilestones.map((r) => r.id));
    const keptIds = new Set(
      validatedMilestones.filter((m) => m.id && existingIds.has(m.id)).map((m) => m.id)
    );

    // Ensure no milestone with recorded payments is removed or reduced below its received amount
    for (const oldId of existingIds) {
      if (!keptIds.has(oldId)) {
        const [payRows] = await conn.query(
          'SELECT COUNT(*) AS cnt FROM project_payments WHERE milestone_id = ?',
          [oldId]
        );
        if (Number(payRows[0]?.cnt || 0) > 0) {
          return res.status(400).json({
            message: 'Cannot remove a milestone that already has payments recorded. Delete its payments first.',
          });
        }
      }
    }

    for (const m of validatedMilestones) {
      if (m.id && existingIds.has(m.id)) {
        const [paidRows] = await conn.query(
          'SELECT COALESCE(SUM(amount), 0) AS paid FROM project_payments WHERE milestone_id = ?',
          [m.id]
        );
        const alreadyPaidPaise = toPaise(paidRows[0]?.paid || 0);
        if (m.amountPaise < alreadyPaidPaise) {
          return res.status(400).json({
            message: `Milestone "${m.name}" cannot be less than ₹${fromPaise(alreadyPaidPaise).toLocaleString('en-IN')} already received.`,
          });
        }
      }
    }

    await conn.beginTransaction();

    await conn.execute('UPDATE projects SET client_name = ?, costing = ? WHERE id = ?', [
      nextClientName,
      paiseToDecimalString(nextContractPaise),
      projectId,
    ]);

    for (const oldId of existingIds) {
      if (!keptIds.has(oldId)) {
        await conn.execute('DELETE FROM project_milestones WHERE id = ?', [oldId]);
      }
    }

    for (const m of validatedMilestones) {
      if (m.id && existingIds.has(m.id)) {
        await conn.execute(
          `UPDATE project_milestones
           SET name = ?, amount = ?, due_date = ?, sort_order = ?, is_advance = ?
           WHERE id = ? AND project_id = ?`,
          [m.name, paiseToDecimalString(m.amountPaise), m.dueDate, m.sortOrder, m.isAdvance, m.id, projectId]
        );
      } else {
        await conn.execute(
          `INSERT INTO project_milestones (project_id, name, amount, due_date, sort_order, is_advance)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [projectId, m.name, paiseToDecimalString(m.amountPaise), m.dueDate, m.sortOrder, m.isAdvance]
        );
      }
    }

    await conn.commit();
    const [updated] = await loadAllProjectPayments(projectId);
    res.status(200).json(updated);
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// POST /api/project-payments/:projectId/payments — record a payment against a milestone
router.post('/:projectId/payments', async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const projectId = Number(req.params.projectId);
    const {
      milestoneId,
      amount,
      paymentDate,
      paymentMethod = 'Bank Transfer',
      transactionRef = '',
      notes = '',
    } = req.body;

    if (!projectId || !milestoneId) {
      return res.status(400).json({ message: 'Project and milestone are required' });
    }
    if (!isPositiveAmount(amount)) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    if (!VALID_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }
    const normalizedDate = normalizeDateString(paymentDate) || getIndiaDateString();
    const amountPaise = toPaise(amount);

    const [projRows] = await conn.query('SELECT id, costing FROM projects WHERE id = ? LIMIT 1', [projectId]);
    if (!projRows[0]) return res.status(404).json({ message: 'Project not found' });

    const [msRows] = await conn.query(
      'SELECT * FROM project_milestones WHERE id = ? AND project_id = ? LIMIT 1',
      [Number(milestoneId), projectId]
    );
    const milestone = msRows[0];
    if (!milestone) return res.status(404).json({ message: 'Selected milestone not found for this project' });

    const [projPaidRows] = await conn.query(
      'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM project_payments WHERE project_id = ?',
      [projectId]
    );
    const contractPaise = toPaise(projRows[0].costing);
    const totalPaidPaise = toPaise(projPaidRows[0]?.total_paid || 0);
    const outstandingPaise = Math.max(0, contractPaise - totalPaidPaise);

    // Rule: Payment cannot exceed Outstanding Balance
    if (amountPaise > outstandingPaise) {
      return res.status(400).json({
        message: `Payment cannot exceed Outstanding Balance (₹${fromPaise(outstandingPaise).toLocaleString('en-IN')}).`,
      });
    }

    const [msPaidRows] = await conn.query(
      'SELECT COALESCE(SUM(amount), 0) AS ms_paid FROM project_payments WHERE milestone_id = ?',
      [milestone.id]
    );
    const msRemainingPaise = Math.max(0, toPaise(milestone.amount) - toPaise(msPaidRows[0]?.ms_paid || 0));
    if (amountPaise > msRemainingPaise) {
      return res.status(400).json({
        message: `Payment exceeds remaining balance for "${milestone.name}" (₹${fromPaise(msRemainingPaise).toLocaleString('en-IN')}).`,
      });
    }

    await conn.beginTransaction();
    const receiptNo = await generateReceiptNumber(conn, normalizedDate);
    const [result] = await conn.execute(
      `INSERT INTO project_payments
       (receipt_no, project_id, milestone_id, amount, payment_date, payment_method, transaction_ref, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptNo,
        projectId,
        milestone.id,
        paiseToDecimalString(amountPaise),
        normalizedDate,
        paymentMethod,
        String(transactionRef || '').trim(),
        String(notes || '').trim(),
        req.user.id,
      ]
    );
    await conn.commit();

    const [updatedProject] = await loadAllProjectPayments(projectId);
    const createdPayment = updatedProject.payments.find((p) => p.id === result.insertId) || null;
    res.status(201).json({ project: updatedProject, payment: createdPayment });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// PUT /api/project-payments/payments/:paymentId — edit a recorded payment
router.put('/payments/:paymentId', async (req, res) => {
  try {
    const paymentId = Number(req.params.paymentId);
    const existingRows = await query('SELECT * FROM project_payments WHERE id = ? LIMIT 1', [paymentId]);
    const current = existingRows[0];
    if (!current) return res.status(404).json({ message: 'Payment record not found' });

    const {
      milestoneId,
      amount,
      paymentDate,
      paymentMethod,
      transactionRef,
      notes,
    } = req.body;

    const nextMilestoneId = milestoneId !== undefined ? Number(milestoneId) : current.milestone_id;
    const nextAmountPaise = amount !== undefined ? toPaise(amount) : toPaise(current.amount);
    const nextDate =
      paymentDate !== undefined ? normalizeDateString(paymentDate) || current.payment_date : current.payment_date;
    const nextMethod = paymentMethod !== undefined ? paymentMethod : current.payment_method;

    if (!isPositiveAmount(fromPaise(nextAmountPaise))) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }
    if (!VALID_METHODS.includes(nextMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    const projRows = await query('SELECT id, costing FROM projects WHERE id = ? LIMIT 1', [current.project_id]);
    const msRows = await query(
      'SELECT * FROM project_milestones WHERE id = ? AND project_id = ? LIMIT 1',
      [nextMilestoneId, current.project_id]
    );
    if (!msRows[0]) return res.status(404).json({ message: 'Milestone not found for this project' });

    const [otherProjPaid] = await query(
      'SELECT COALESCE(SUM(amount), 0) AS total_paid FROM project_payments WHERE project_id = ? AND id <> ?',
      [current.project_id, paymentId]
    );
    const contractPaise = toPaise(projRows[0].costing);
    const maxForProject = Math.max(0, contractPaise - toPaise(otherProjPaid.total_paid || 0));
    if (nextAmountPaise > maxForProject) {
      return res.status(400).json({
        message: `Updated payment cannot exceed Outstanding Balance (₹${fromPaise(maxForProject).toLocaleString('en-IN')}).`,
      });
    }

    const [otherMsPaid] = await query(
      'SELECT COALESCE(SUM(amount), 0) AS ms_paid FROM project_payments WHERE milestone_id = ? AND id <> ?',
      [nextMilestoneId, paymentId]
    );
    const maxForMilestone = Math.max(0, toPaise(msRows[0].amount) - toPaise(otherMsPaid.ms_paid || 0));
    if (nextAmountPaise > maxForMilestone) {
      return res.status(400).json({
        message: `Updated payment exceeds remaining balance for "${msRows[0].name}" (₹${fromPaise(maxForMilestone).toLocaleString('en-IN')}).`,
      });
    }

    await query(
      `UPDATE project_payments
       SET milestone_id = ?, amount = ?, payment_date = ?, payment_method = ?, transaction_ref = ?, notes = ?
       WHERE id = ?`,
      [
        nextMilestoneId,
        paiseToDecimalString(nextAmountPaise),
        nextDate,
        nextMethod,
        transactionRef !== undefined ? String(transactionRef || '').trim() : current.transaction_ref,
        notes !== undefined ? String(notes || '').trim() : current.notes,
        paymentId,
      ]
    );

    const [updatedProject] = await loadAllProjectPayments(current.project_id);
    res.status(200).json({ project: updatedProject });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/project-payments/payments/:paymentId — delete a recorded payment
router.delete('/payments/:paymentId', async (req, res) => {
  try {
    const paymentId = Number(req.params.paymentId);
    const existingRows = await query('SELECT project_id FROM project_payments WHERE id = ? LIMIT 1', [paymentId]);
    if (!existingRows[0]) return res.status(404).json({ message: 'Payment record not found' });

    const projectId = existingRows[0].project_id;
    await query('DELETE FROM project_payments WHERE id = ?', [paymentId]);
    const [updatedProject] = await loadAllProjectPayments(projectId);
    res.status(200).json({ message: 'Payment deleted', project: updatedProject });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
