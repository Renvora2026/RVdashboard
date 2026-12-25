// Automated Backend, DB, Math & Security Test Suite (node:test)
// Runs strictly against isolated employee_management_test with "today" frozen to 2026-12-25
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import {
  startTestServer,
  resetTestData,
  seedEmployeeUser,
  dbQuery as query,
  TEST_UPLOAD_ROOT,
} from './testServer.mjs';
import { formatCurrency } from '../frontend/src/utils/formatters.js';

let baseUrl;
let stop;
let adminToken;
let empToken;
let empUser;
let empNoSalary;

const api = async (path, { method = 'GET', token, body, isFormData = false } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, data: json, raw: text };
};

before(async () => {
  const started = await startTestServer(0);
  baseUrl = started.baseUrl;
  stop = started.stop;
  await resetTestData();

  empUser = await seedEmployeeUser({
    code: 'EMP-001',
    name: 'Alice Dev',
    email: 'alice@renvora.local',
    salary: 3500,
  });
  empNoSalary = await seedEmployeeUser({
    code: 'EMP-002',
    name: 'Bob NoSalary',
    email: 'bob@renvora.local',
    salary: 0,
  });

  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'TestAdmin1', password: 'TestPassword1' },
  });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.data.token;

  const empLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'EMP-001', password: 'EmpPassword1' },
  });
  assert.equal(empLogin.status, 200);
  empToken = empLogin.data.token;
});

after(async () => {
  await stop();
  if (fs.existsSync(TEST_UPLOAD_ROOT)) {
    fs.rmSync(TEST_UPLOAD_ROOT, { recursive: true, force: true });
  }
});

// ==================== 1. PAYROLL ====================

test('PAY-01: Base 3,500 + Bonus 500 - Deductions 200 = Net Payable 3,800', async () => {
  const res = await api('/api/payments', {
    method: 'POST',
    token: adminToken,
    body: {
      employeeId: empUser.employeeId,
      paymentMonth: '2026-10',
      baseSalary: 3500,
      bonus: 500,
      deductions: 200,
      status: 'Pending',
    },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.netAmount, 3800);
});

test('PAY-02: Deductions greater than Base + Bonus must be rejected with a message', async () => {
  const res = await api('/api/payments', {
    method: 'POST',
    token: adminToken,
    body: {
      employeeId: empUser.employeeId,
      paymentMonth: '2026-09',
      baseSalary: 1000,
      bonus: 200,
      deductions: 5000,
      status: 'Pending',
    },
  });
  // Expected per test spec: rejected (4xx) with a message
  assert.ok(
    res.status >= 400 && res.status < 500,
    `Expected 4xx rejection when Deductions (5000) > Base+Bonus (1200), got HTTP ${res.status} with netAmount=${res.data?.netAmount}`
  );
});

test('PAY-03: Negative value in Base, Bonus or Deductions must be rejected', async () => {
  for (const field of ['baseSalary', 'bonus', 'deductions']) {
    const res = await api('/api/payments', {
      method: 'POST',
      token: adminToken,
      body: {
        employeeId: empUser.employeeId,
        paymentMonth: '2026-08',
        baseSalary: 1000,
        bonus: 0,
        deductions: 0,
        [field]: -50,
        status: 'Pending',
      },
    });
    assert.equal(res.status, 400, `Expected 400 for negative ${field}, got ${res.status}`);
  }
});

test('PAY-04: Generate payroll twice for 2026-12 creates only one entry per employee', async () => {
  const first = await api('/api/payments/generate', {
    method: 'POST',
    token: adminToken,
    body: { paymentMonth: '2026-12' },
  });
  assert.equal(first.status, 201);
  const second = await api('/api/payments/generate', {
    method: 'POST',
    token: adminToken,
    body: { paymentMonth: '2026-12' },
  });
  assert.equal(second.status, 201);
  assert.equal(second.data.createdCount, 0);

  const list = await api('/api/payments?month=2026-12', { token: adminToken });
  const emp1Entries = list.data.payments.filter((p) => p.employeeId._id === String(empUser.employeeId));
  assert.equal(emp1Entries.length, 1);
});

test('PAY-05: Changing an employee salary after payroll exists leaves old record unchanged', async () => {
  const beforeList = await api('/api/payments?month=2026-12', { token: adminToken });
  const beforeRec = beforeList.data.payments.find((p) => p.employeeId._id === String(empUser.employeeId));
  assert.equal(beforeRec.baseSalary, 3500);

  await query('UPDATE employees SET salary = 9999 WHERE id = ?', [empUser.employeeId]);

  const afterList = await api('/api/payments?month=2026-12', { token: adminToken });
  const afterRec = afterList.data.payments.find((p) => p.employeeId._id === String(empUser.employeeId));
  assert.equal(afterRec.baseSalary, 3500);

  // Restore
  await query('UPDATE employees SET salary = 3500 WHERE id = ?', [empUser.employeeId]);
});

test('PAY-06: Generate payroll for employee with no salary set warns AND creates no silent 0 entry', async () => {
  const gen = await api('/api/payments/generate', {
    method: 'POST',
    token: adminToken,
    body: { paymentMonth: '2026-11' },
  });
  assert.equal(gen.status, 201);
  assert.ok(Array.isArray(gen.data.warnings) && gen.data.warnings.length > 0, 'Expected warning for missing salary');

  const list = await api('/api/payments?month=2026-11', { token: adminToken });
  const bobEntry = list.data.payments.find((p) => p.employeeId._id === String(empNoSalary.employeeId));
  assert.equal(
    bobEntry,
    undefined,
    `Expected NO silent 0 payroll entry for EMP-002, but found entry with baseSalary=${bobEntry?.baseSalary}`
  );
});

test('PAY-07: Status Paid without a Payment Date must be rejected', async () => {
  const res = await api('/api/payments', {
    method: 'POST',
    token: adminToken,
    body: {
      employeeId: empUser.employeeId,
      paymentMonth: '2026-07',
      baseSalary: 3500,
      bonus: 0,
      deductions: 0,
      status: 'Paid',
      // paymentDate intentionally omitted
    },
  });
  assert.ok(
    res.status >= 400 && res.status < 500,
    `Expected 4xx rejection for status=Paid without paymentDate, got HTTP ${res.status} with paymentDate=${res.data?.paymentDate}`
  );
});

// ==================== 2. EXPENSES ====================

test('EXP-01 & EXP-02: Paid expense raises Paid total; Pending expense raises Pending only (Net Profit unchanged)', async () => {
  const dshBefore = await api('/api/finance/summary?month=2026-12', { token: adminToken });

  const paid = await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Cloud Server',
      category: 'Hosting',
      amount: 5000,
      expenseDate: '2026-12-20',
      paidDate: '2026-12-20',
      status: 'Paid',
      paymentMethod: 'UPI',
    },
  });
  assert.equal(paid.status, 201);

  const afterPaid = await api('/api/expenses?month=2026-12', { token: adminToken });
  assert.equal(afterPaid.data.summary.paidAmount, 5000);
  const dshAfterPaid = await api('/api/finance/summary?month=2026-12', { token: adminToken });
  assert.equal(dshAfterPaid.data.netProfit, dshBefore.data.netProfit - 5000);

  const pending = await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Office Rent',
      category: 'Rent',
      amount: 2000,
      expenseDate: '2026-12-22',
      status: 'Pending',
      paymentMethod: 'Bank Transfer',
    },
  });
  assert.equal(pending.status, 201);

  const afterPending = await api('/api/expenses?month=2026-12', { token: adminToken });
  assert.equal(afterPending.data.summary.pendingAmount, 2000);
  const dshAfterPending = await api('/api/finance/summary?month=2026-12', { token: adminToken });
  assert.equal(dshAfterPending.data.netProfit, dshAfterPaid.data.netProfit);
});

test('EXP-03: Empty title, amount 0 or negative amount rejected', async () => {
  const cases = [
    { title: '', amount: 100 },
    { title: 'Zero', amount: 0 },
    { title: 'Neg', amount: -250 },
  ];
  for (const c of cases) {
    const res = await api('/api/expenses', {
      method: 'POST',
      token: adminToken,
      body: { ...c, category: 'Other', expenseDate: '2026-12-25', status: 'Pending' },
    });
    assert.equal(res.status, 400);
  }
});

test('EXP-04: Expense Date 30-11-2026, Paid Date 02-12-2026 counted in December cash flow', async () => {
  const created = await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Cross Month Software',
      category: 'Software',
      amount: 1500,
      expenseDate: '2026-11-30',
      paidDate: '2026-12-02',
      status: 'Paid',
      paymentMethod: 'Card',
    },
  });
  assert.equal(created.status, 201);

  const nov = await api('/api/finance/summary?month=2026-11', { token: adminToken });
  const dec = await api('/api/finance/summary?month=2026-12', { token: adminToken });
  assert.equal(nov.data.otherExpenses, 0);
  assert.equal(dec.data.otherExpenses, 6500); // 5000 + 1500
});

test('EXP-05: Upload receipt over 10 MB or .exe file is rejected', async () => {
  // .exe upload
  const fdExe = new FormData();
  fdExe.append('title', 'Bad File');
  fdExe.append('category', 'Other');
  fdExe.append('amount', '100');
  fdExe.append('expenseDate', '2026-12-25');
  fdExe.append('status', 'Paid');
  fdExe.append('receipt', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'virus.exe');
  const resExe = await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: fdExe,
    isFormData: true,
  });
  assert.ok(resExe.status >= 400, `Expected rejection for .exe, got ${resExe.status}`);

  // >10 MB PDF upload
  const bigBuf = Buffer.alloc(10 * 1024 * 1024 + 1024, 0x20);
  const fdBig = new FormData();
  fdBig.append('title', 'Too Big');
  fdBig.append('category', 'Other');
  fdBig.append('amount', '100');
  fdBig.append('expenseDate', '2026-12-25');
  fdBig.append('status', 'Paid');
  fdBig.append('receipt', new Blob([bigBuf], { type: 'application/pdf' }), 'huge.pdf');
  const resBig = await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: fdBig,
    isFormData: true,
  });
  assert.ok(resBig.status >= 400, `Expected rejection for >10MB file, got ${resBig.status}`);
});

test('EXP-06: Filter by month, category and status returns exact rows and totals', async () => {
  const filtered = await api('/api/expenses?month=2026-12&category=Hosting&status=Paid', {
    token: adminToken,
  });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.data.expenses.length, 1);
  assert.equal(filtered.data.summary.paidAmount, 5000);
});

// ==================== 3. PROJECT PAYMENTS ====================

test('PRJ-04: Save schedule with empty Client Name must be rejected with a message', async () => {
  const projRes = await query(
    `INSERT INTO projects (name, client_name, start_date, costing, status)
     VALUES ('New', '', '2026-12-01', 120000.00, 'In Progress')`
  );
  const pid = projRes.insertId;

  const res = await api(`/api/project-payments/${pid}/schedule`, {
    method: 'PUT',
    token: adminToken,
    body: {
      clientName: '',
      contractValue: 120000,
      milestones: [
        { name: 'Advance', amount: 36000, dueDate: '2026-12-01', isAdvance: true },
        { name: 'Milestone 1', amount: 48000, dueDate: '2026-12-15' },
        { name: 'Final Payment', amount: 36000, dueDate: '2027-01-31' },
      ],
    },
  });
  assert.ok(
    res.status >= 400 && res.status < 500,
    `Expected 4xx rejection for empty clientName, got HTTP ${res.status}`
  );
});

test('PRJ-05, PRJ-06, PRJ-07, PRJ-08, PRJ-10: Project schedule, statuses, Due Today, overpay block & receipt', async () => {
  const projRows = await query("SELECT id FROM projects WHERE name = 'New' LIMIT 1");
  const pid = projRows[0].id;

  const saved = await api(`/api/project-payments/${pid}/schedule`, {
    method: 'PUT',
    token: adminToken,
    body: {
      clientName: 'Acme Corp',
      contractValue: 120000,
      milestones: [
        { name: 'Advance', amount: 36000, dueDate: '2026-12-01', isAdvance: true },
        { name: 'Milestone 1', amount: 48000, dueDate: '2026-12-15' },
        { name: 'Final Payment', amount: 36000, dueDate: '2027-01-31' },
      ],
    },
  });
  assert.equal(saved.status, 200);
  const [mAdv, m1] = saved.data.milestones;

  const p1 = await api(`/api/project-payments/${pid}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: mAdv._id, amount: 36000, paymentDate: '2026-12-01', paymentMethod: 'Bank Transfer', transactionRef: 'UTR-ADV-1' },
  });
  assert.equal(p1.status, 201);

  const p2 = await api(`/api/project-payments/${pid}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: m1._id, amount: 10000, paymentDate: '2026-12-16', paymentMethod: 'UPI', transactionRef: 'UPI-M1-1' },
  });
  assert.equal(p2.status, 201);

  // PRJ-05 & PRJ-06
  const prj = p2.data.project;
  assert.equal(prj.totalReceived, 46000);
  assert.equal(prj.outstandingBalance, 74000);
  assert.equal(prj.overdueAmount, 38000);
  assert.equal(prj.upcomingAmount, 36000);
  assert.deepEqual(
    prj.milestones.map((m) => m.status),
    ['Paid', 'Overdue', 'Upcoming']
  );

  // PRJ-10 receipt fields
  const rec = p2.data.payment;
  assert.equal(rec.clientName, 'Acme Corp');
  assert.equal(rec.projectName, 'New');
  assert.equal(rec.amount, 10000);
  assert.equal(rec.paymentDate, '2026-12-16');
  assert.equal(rec.transactionRef, 'UPI-M1-1');
  assert.ok(/^RVP-2026-\d{4}$/.test(rec.receiptNo));

  // PRJ-08 overpay 74,001 rejected
  const over = await api(`/api/project-payments/${pid}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: m1._id, amount: 74001, paymentDate: '2026-12-25', paymentMethod: 'UPI' },
  });
  assert.equal(over.status, 400);

  // PRJ-07 Due Today check (separate project)
  const dtProj = await query(
    `INSERT INTO projects (name, client_name, start_date, costing, status)
     VALUES ('DueTodayProj', 'Beta LLC', '2026-12-01', 10000.00, 'In Progress')`
  );
  const dtSaved = await api(`/api/project-payments/${dtProj.insertId}/schedule`, {
    method: 'PUT',
    token: adminToken,
    body: {
      clientName: 'Beta LLC',
      contractValue: 10000,
      milestones: [{ name: 'Advance', amount: 10000, dueDate: '2026-12-25', isAdvance: true }],
    },
  });
  assert.equal(dtSaved.status, 200);
  assert.equal(dtSaved.data.milestones[0].status, 'Due Today');
  assert.equal(dtSaved.data.overdueAmount, 0);
});

// ==================== 4. DASHBOARD ====================

test('DSH-01, DSH-02, DSH-03, DSH-04: Exact Dashboard reset scenario', async () => {
  await resetTestData();
  const emp = await seedEmployeeUser({
    code: 'EMP-100',
    name: 'Dev One',
    email: 'dev1@renvora.local',
    salary: 3500,
  });

  // PRJ-05 schedule and payments
  const pRes = await query(
    `INSERT INTO projects (name, client_name, start_date, costing, status)
     VALUES ('New', 'Acme Corp', '2026-12-01', 120000.00, 'In Progress')`
  );
  const sched = await api(`/api/project-payments/${pRes.insertId}/schedule`, {
    method: 'PUT',
    token: adminToken,
    body: {
      clientName: 'Acme Corp',
      contractValue: 120000,
      milestones: [
        { name: 'Advance', amount: 36000, dueDate: '2026-12-01', isAdvance: true },
        { name: 'Milestone 1', amount: 48000, dueDate: '2026-12-15' },
        { name: 'Final Payment', amount: 36000, dueDate: '2027-01-31' },
      ],
    },
  });
  await api(`/api/project-payments/${pRes.insertId}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: sched.data.milestones[0]._id, amount: 36000, paymentDate: '2026-12-01' },
  });
  await api(`/api/project-payments/${pRes.insertId}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: sched.data.milestones[1]._id, amount: 10000, paymentDate: '2026-12-16' },
  });

  // Salary 3,500 paid 10-12-2026
  await api('/api/payments', {
    method: 'POST',
    token: adminToken,
    body: {
      employeeId: emp.employeeId,
      paymentMonth: '2026-12',
      baseSalary: 3500,
      status: 'Paid',
      paymentDate: '2026-12-10',
    },
  });

  // Expenses: 5,000 paid 20-12, 2,000 pending 22-12, 1,000 paid 05-11
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Dec Paid', category: 'Hosting', amount: 5000, expenseDate: '2026-12-20', paidDate: '2026-12-20', status: 'Paid' },
  });
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Dec Pending', category: 'Rent', amount: 2000, expenseDate: '2026-12-22', status: 'Pending' },
  });
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Nov Paid', category: 'Software', amount: 1000, expenseDate: '2026-11-05', paidDate: '2026-11-05', status: 'Paid' },
  });

  // DSH-01: December 2026
  const dec = await api('/api/finance/summary?month=2026-12', { token: adminToken });
  assert.equal(dec.data.totalRevenue, 46000);
  assert.equal(dec.data.salariesPaid, 3500);
  assert.equal(dec.data.otherExpenses, 5000);
  assert.equal(dec.data.netProfit, 37500);

  // DSH-02: November 2026
  const nov = await api('/api/finance/summary?month=2026-11', { token: adminToken });
  assert.equal(nov.data.totalRevenue, 0);
  assert.equal(nov.data.netProfit, -1000);
  assert.equal(nov.data.isLoss, true);

  // DSH-03 & DSH-04: All Months
  const all = await api('/api/finance/summary?month=all', { token: adminToken });
  assert.equal(all.data.totalRevenue, 46000);
  assert.equal(all.data.totalOutflow, 9500);
  assert.equal(all.data.netProfit, 36500);
  assert.equal(all.data.pending.projectOutstanding, 74000);
  assert.equal(all.data.pending.projectOverdue, 38000);
});

// ==================== 6. SECURITY & FORMATTING ====================

test('SEC-02 & SEC-03: Employee gets 403 and logged-out gets 401 on all finance APIs & receipts', async () => {
  // Re-seed employee token after resetTestData
  const empLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'EMP-100', password: 'EmpPassword1' },
  });
  const eToken = empLogin.data.token;

  const endpoints = [
    '/api/payments',
    '/api/expenses',
    '/api/expenses/1/receipt',
    '/api/project-payments',
    '/api/finance/summary?month=all',
  ];

  for (const ep of endpoints) {
    const unauth = await api(ep);
    assert.equal(unauth.status, 401, `SEC-03 expected 401 on ${ep}, got ${unauth.status}`);

    const forb = await api(ep, { token: eToken });
    assert.equal(forb.status, 403, `SEC-02 expected 403 on ${ep}, got ${forb.status}`);
  }
});

test('SEC-04: Format 120000 as ₹1,20,000.00', () => {
  assert.equal(formatCurrency(120000), '₹1,20,000.00');
});

test('SEC-05: 0.10 + 0.20 as two expenses sums to exact ₹0.30', async () => {
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Ten Paise', category: 'Other', amount: 0.1, expenseDate: '2026-01-10', paidDate: '2026-01-10', status: 'Paid' },
  });
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Twenty Paise', category: 'Other', amount: 0.2, expenseDate: '2026-01-10', paidDate: '2026-01-10', status: 'Paid' },
  });
  const res = await api('/api/expenses?month=2026-01', { token: adminToken });
  assert.equal(res.data.summary.paidAmount, 0.3);
  assert.equal(formatCurrency(res.data.summary.paidAmount), '₹0.30');
});

// ==================== 7. TASK SOLUTION ====================

test('TSK-01: Marking a task as Done requires a non-empty solution and saves it', async () => {
  const empLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'EMP-100', password: 'EmpPassword1' },
  });
  const eToken = empLogin.data.token;
  const empId = empLogin.data.user.employeeId;

  // Reject creating a task directly as Done without solution
  const createNoSol = await api('/api/tasks', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Fix Login Bug',
      description: 'Investigate invalid credentials error',
      assignedTo: empId,
      status: 'Done',
    },
  });
  assert.equal(createNoSol.status, 400);

  // Create normal Todo task
  const created = await api('/api/tasks', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Fix Login Bug',
      description: 'Investigate invalid credentials error',
      assignedTo: empId,
      status: 'Todo',
    },
  });
  assert.equal(created.status, 201);
  const taskId = created.data._id;

  // Employee cannot mark Done without solution
  const empNoSol = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: eToken,
    body: { status: 'Done', solution: '   ' },
  });
  assert.equal(empNoSol.status, 400);

  // Admin/creator also cannot mark Done without solution
  const adminNoSol = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: adminToken,
    body: { status: 'Done' },
  });
  assert.equal(adminNoSol.status, 400);

  // Employee marks Done with a solution
  const doneRes = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: eToken,
    body: {
      status: 'Done',
      solution: 'Trimmed employeeId input and reloaded env config.',
      loggedHours: 2.5,
    },
  });
  assert.equal(doneRes.status, 200);
  assert.equal(doneRes.data.status, 'Done');
  assert.equal(doneRes.data.solution, 'Trimmed employeeId input and reloaded env config.');
});

test('TSK-03: Employees cannot move task status backward; Admins still can', async () => {
  const empLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'EMP-100', password: 'EmpPassword1' },
  });
  const eToken = empLogin.data.token;
  const empId = empLogin.data.user.employeeId;

  const created = await api('/api/tasks', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Forward Only Task', assignedTo: empId, status: 'Todo' },
  });
  const taskId = created.data._id;

  // Move forward: Todo -> In Progress
  const toInProg = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: eToken,
    body: { status: 'In Progress' },
  });
  assert.equal(toInProg.status, 200);

  // Backward blocked: In Progress -> Todo
  const backToTodo = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: eToken,
    body: { status: 'Todo' },
  });
  assert.equal(backToTodo.status, 400);

  // Move forward: In Progress -> Done (with solution)
  const toDone = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: eToken,
    body: { status: 'Done', solution: 'Completed implementation.' },
  });
  assert.equal(toDone.status, 200);

  // Backward blocked: Done -> In Progress / Todo / Review
  for (const prevStatus of ['Review', 'In Progress', 'Todo']) {
    const blocked = await api(`/api/tasks/${taskId}`, {
      method: 'PUT',
      token: eToken,
      body: { status: prevStatus },
    });
    assert.equal(blocked.status, 400, `Expected employee revert Done -> ${prevStatus} to be rejected`);
  }

  // Admin can still reopen: Done -> In Progress
  const adminReopen = await api(`/api/tasks/${taskId}`, {
    method: 'PUT',
    token: adminToken,
    body: { status: 'In Progress' },
  });
  assert.equal(adminReopen.status, 200);
  assert.equal(adminReopen.data.status, 'In Progress');
});
