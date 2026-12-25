import express from 'express';
import { query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  toPaise,
  fromPaise,
  getIndiaDateString,
  normalizeDateString,
  normalizeMonthString,
} from '../utils/money.js';
import { computeProjectPaymentState } from './projectPaymentRoutes.js';

const router = express.Router();

const formatMonthShort = (ym) => {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-IN', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
};

// Pure server-side finance calculation in exact integer paise
export const computeFinanceSummary = ({
  month = 'all',
  projectPaymentRows = [],
  salaryRows = [],
  expenseRows = [],
  projects = [],
  milestoneRows = [],
  todayStr = getIndiaDateString(),
}) => {
  const isMonthFiltered = Boolean(month && month !== 'all');
  const targetMonth = isMonthFiltered ? month : null;

  let revenuePaise = 0;
  let salariesPaidPaise = 0;
  let otherExpensesPaise = 0;
  let pendingSalariesPaise = 0;
  let pendingExpensesPaise = 0;

  // Monthly cashflow buckets (only actual money moved!)
  const monthlyMap = new Map();
  const ensureMonth = (ym) => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return null;
    if (!monthlyMap.has(ym)) {
      monthlyMap.set(ym, {
        month: ym,
        revenuePaise: 0,
        salariesPaise: 0,
        expensesPaise: 0,
      });
    }
    return monthlyMap.get(ym);
  };

  // 1. Project payments actually received (including advances), bucketed by payment_date
  for (const pp of projectPaymentRows) {
    const payDate = normalizeDateString(pp.payment_date);
    const payMonth = payDate ? payDate.slice(0, 7) : null;
    const amtPaise = toPaise(pp.amount);

    if (payMonth) {
      ensureMonth(payMonth).revenuePaise += amtPaise;
    }
    if (!isMonthFiltered || payMonth === targetMonth) {
      revenuePaise += amtPaise;
    }
  }

  // 2. Employee salaries: Paid counted by payment_date (fallback payment_month if legacy null)
  for (const sal of salaryRows) {
    const amtPaise = toPaise(sal.net_amount);
    if (sal.status === 'Paid') {
      const movedDate = normalizeDateString(sal.payment_date);
      const movedMonth = movedDate ? movedDate.slice(0, 7) : normalizeMonthString(sal.payment_month);
      if (movedMonth) {
        ensureMonth(movedMonth).salariesPaise += amtPaise;
      }
      if (!isMonthFiltered || movedMonth === targetMonth) {
        salariesPaidPaise += amtPaise;
      }
    } else {
      const pendingMonth = normalizeMonthString(sal.payment_month);
      if (!isMonthFiltered || pendingMonth === targetMonth) {
        pendingSalariesPaise += amtPaise;
      }
    }
  }

  // 3. Other expenses: Paid counted by paid_date (fallback expense_date if legacy null)
  for (const exp of expenseRows) {
    const amtPaise = toPaise(exp.amount);
    if (exp.status === 'Paid') {
      const movedDate = normalizeDateString(exp.paid_date) || normalizeDateString(exp.expense_date);
      const movedMonth = movedDate ? movedDate.slice(0, 7) : null;
      if (movedMonth) {
        ensureMonth(movedMonth).expensesPaise += amtPaise;
      }
      if (!isMonthFiltered || movedMonth === targetMonth) {
        otherExpensesPaise += amtPaise;
      }
    } else {
      const pendingDate = normalizeDateString(exp.expense_date);
      const pendingMonth = pendingDate ? pendingDate.slice(0, 7) : null;
      if (!isMonthFiltered || pendingMonth === targetMonth) {
        pendingExpensesPaise += amtPaise;
      }
    }
  }

  // 4. Project Outstanding & Overdue (separate from Revenue and Net Profit!)
  const milestonesByProject = new Map();
  for (const m of milestoneRows) {
    if (!milestonesByProject.has(m.project_id)) milestonesByProject.set(m.project_id, []);
    milestonesByProject.get(m.project_id).push(m);
  }
  const paymentsByProject = new Map();
  for (const pp of projectPaymentRows) {
    if (!paymentsByProject.has(pp.project_id)) paymentsByProject.set(pp.project_id, []);
    paymentsByProject.get(pp.project_id).push(pp);
  }

  let projectOutstandingPaise = 0;
  let projectOverduePaise = 0;
  let projectUpcomingPaise = 0;

  for (const proj of projects) {
    const state = computeProjectPaymentState(
      proj,
      milestonesByProject.get(proj.id) || [],
      paymentsByProject.get(proj.id) || [],
      todayStr
    );
    projectOutstandingPaise += toPaise(state.outstandingBalance);
    projectOverduePaise += toPaise(state.overdueAmount);
    projectUpcomingPaise += toPaise(state.upcomingAmount);
  }

  const totalOutflowPaise = salariesPaidPaise + otherExpensesPaise;
  const netProfitPaise = revenuePaise - totalOutflowPaise;

  // Build sorted monthly trend array (last 12 months with data, plus target month if empty)
  if (isMonthFiltered && !monthlyMap.has(targetMonth)) {
    ensureMonth(targetMonth);
  }
  const monthlySeries = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12)
    .map((m) => ({
      month: m.month,
      label: formatMonthShort(m.month),
      revenue: fromPaise(m.revenuePaise),
      salariesPaid: fromPaise(m.salariesPaise),
      otherExpenses: fromPaise(m.expensesPaise),
      totalOutflow: fromPaise(m.salariesPaise + m.expensesPaise),
      netProfit: fromPaise(m.revenuePaise - m.salariesPaise - m.expensesPaise),
    }));

  return {
    month: isMonthFiltered ? targetMonth : 'all',
    totalRevenue: fromPaise(revenuePaise),
    salariesPaid: fromPaise(salariesPaidPaise),
    otherExpenses: fromPaise(otherExpensesPaise),
    totalOutflow: fromPaise(totalOutflowPaise),
    netProfit: fromPaise(netProfitPaise),
    isLoss: netProfitPaise < 0,
    pending: {
      salaries: fromPaise(pendingSalariesPaise),
      expenses: fromPaise(pendingExpensesPaise),
      projectOutstanding: fromPaise(projectOutstandingPaise),
      projectOverdue: fromPaise(projectOverduePaise),
      projectUpcoming: fromPaise(projectUpcomingPaise),
    },
    monthlySeries,
  };
};

// Protect all finance endpoints so only admins can access them
router.use(authenticate, requireRole('admin'));

// GET /api/finance/summary?month=YYYY-MM|all
router.get('/summary', async (req, res) => {
  try {
    const rawMonth = String(req.query.month || getIndiaDateString().slice(0, 7)).trim();
    const month = rawMonth === 'all' ? 'all' : normalizeMonthString(rawMonth);
    if (!month) {
      return res.status(400).json({ message: 'Valid month (YYYY-MM) or "all" is required' });
    }

    const [projectPaymentRows, salaryRows, expenseRows, projects, milestoneRows] = await Promise.all([
      query('SELECT id, project_id, milestone_id, amount, payment_date FROM project_payments'),
      query('SELECT id, payment_month, net_amount, status, payment_date FROM monthly_payments'),
      query('SELECT id, amount, expense_date, paid_date, status FROM expenses'),
      query('SELECT id, name, client_name, costing, status FROM projects'),
      query('SELECT id, project_id, name, amount, due_date, sort_order, is_advance FROM project_milestones'),
    ]);

    const summary = computeFinanceSummary({
      month,
      projectPaymentRows,
      salaryRows,
      expenseRows,
      projects,
      milestoneRows,
    });

    res.status(200).json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
