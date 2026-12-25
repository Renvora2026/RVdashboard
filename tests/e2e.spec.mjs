// Playwright E2E test suite for Renvora Tech Finance, Security & Chat Sound
// Targets ONLY the isolated test server (http://127.0.0.1:5055) and employee_management_test
// "Today" is frozen to 2026-12-25T10:00:00.000Z (25 Dec 2026, 15:30 IST)
import { test, expect } from '@playwright/test';
import {
  resetTestData,
  seedEmployeeUser,
  dbQuery as query,
  assertTestDb,
  FROZEN_ISO,
} from './testServer.mjs';

const API_BASE = process.env.TEST_API_URL || 'http://127.0.0.1:5055';
const APP_BASE = process.env.TEST_APP_URL || 'http://127.0.0.1:3055';

const api = async (path, { method = 'GET', token, body } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json };
};

// Inject audio telemetry spy before any page script executes
const installAudioSpy = async (page, { simulateAutoplayBlock = false } = {}) => {
  await page.addInitScript(({ block }) => {
    window.__soundEvents = [];
    window.__audioErrors = [];
    window.__userGestured = !block;

    if (block) {
      const markGesture = () => {
        window.__userGestured = true;
      };
      window.addEventListener('pointerdown', markGesture, { capture: true, once: true });
      window.addEventListener('click', markGesture, { capture: true, once: true });
      window.addEventListener('keydown', markGesture, { capture: true, once: true });
    }

    const OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
    if (OrigAudioCtx) {
      class SpyAudioContext extends OrigAudioCtx {
        constructor(...args) {
          super(...args);
          this.__spyState = block ? 'suspended' : 'running';
          Object.defineProperty(this, 'state', {
            configurable: true,
            get: () => this.__spyState,
          });
        }
        resume() {
          if (block && !window.__userGestured) {
            return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
          }
          this.__spyState = 'running';
          return Promise.resolve();
        }
        createOscillator() {
          const osc = super.createOscillator();
          const origStart = osc.start.bind(osc);
          osc.start = (when = 0) => {
            // Two oscillator notes fire per single beep call; group them by time window in tests
            window.__soundEvents.push({
              via: 'webaudio',
              at: performance.now(),
              when,
              freq: osc.frequency?.value || 0,
            });
            try {
              return origStart(when);
            } catch {
              return undefined;
            }
          };
          return osc;
        }
      }
      window.AudioContext = SpyAudioContext;
      window.webkitAudioContext = SpyAudioContext;
    }

    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      // Ignore silent priming (volume === 0) performed on unlock
      if (this.volume > 0) {
        if (block && !window.__userGestured) {
          return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
        }
        window.__soundEvents.push({ via: 'htmlaudio', at: performance.now() });
      }
      try {
        const res = origPlay.apply(this, args);
        if (res && typeof res.catch === 'function') return res.catch(() => {});
        return res;
      } catch {
        return Promise.resolve();
      }
    };
  }, { block: simulateAutoplayBlock });
};

// Collapse two-note oscillator bursts within 250ms into logical beep count
const getBeepCount = async (page) => {
  return page.evaluate(() => {
    const events = window.__soundEvents || [];
    if (events.length === 0) return 0;
    let count = 1;
    let prevAt = events[0].at;
    for (let i = 1; i < events.length; i += 1) {
      if (events[i].at - prevAt > 250) {
        count += 1;
        prevAt = events[i].at;
      }
    }
    return count;
  });
};

const loginInBrowser = async (page, employeeId, password) => {
  await page.clock.setFixedTime(new Date(FROZEN_ISO));
  await page.goto(`${APP_BASE}/login`);
  await page.getByPlaceholder('Enter your Employee ID').fill(employeeId);
  await page.getByPlaceholder('Enter your password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'));
};

let adminToken;
let empToken;
let emp;

test.beforeAll(async () => {
  await assertTestDb();
  const health = await api('/api/health');
  expect(health.status).toBe(200);
  expect(health.data.db).toBe('employee_management_test');
});

test.beforeEach(async () => {
  await resetTestData();
  emp = await seedEmployeeUser({
    code: 'EMP-001',
    name: 'Alice Dev',
    email: 'alice@renvora.local',
    salary: 3500,
    password: 'EmpPassword1',
  });
  const aLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'TestAdmin1', password: 'TestPassword1' },
  });
  expect(aLogin.status).toBe(200);
  adminToken = aLogin.data.token;

  const eLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeId: 'EMP-001', password: 'EmpPassword1' },
  });
  expect(eLogin.status).toBe(200);
  empToken = eLogin.data.token;
});

// ==================== 2. EXPENSES (UI) ====================

test('EXP-06: Filter by month, category and status, then Reset restores rows and totals', async ({ page }) => {
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Cloud Server', category: 'Hosting', amount: 5000, expenseDate: '2026-12-20', paidDate: '2026-12-20', status: 'Paid', paymentMethod: 'UPI' },
  });
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Office Rent', category: 'Rent', amount: 2000, expenseDate: '2026-12-22', status: 'Pending', paymentMethod: 'Bank Transfer' },
  });
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Nov Software', category: 'Software', amount: 1000, expenseDate: '2026-11-05', paidDate: '2026-11-05', status: 'Paid', paymentMethod: 'Card' },
  });

  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/expenses`);
  await expect(page.getByText('Cloud Server')).toBeVisible();
  await expect(page.getByText('Office Rent')).toBeVisible();

  // Apply filter: 2026-12, Hosting, Paid
  await page.locator('input[type="month"]').fill('2026-12');
  await page.locator('select').nth(0).selectOption('Hosting');
  await page.locator('select').nth(1).selectOption('Paid');

  await expect(page.getByText('Cloud Server')).toBeVisible();
  await expect(page.getByText('Office Rent')).toHaveCount(0);
  await expect(page.locator('p:has-text("Paid Expenses") + p')).toHaveText('₹5,000.00');
  await expect(page.locator('p:has-text("Pending Expenses") + p')).toHaveText('₹0.00');

  // Click Reset
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByText('Cloud Server')).toBeVisible();
  await expect(page.getByText('Office Rent')).toBeVisible();
  await expect(page.getByText('Nov Software')).toHaveCount(0);
  await expect(page.locator('p:has-text("Paid Expenses") + p')).toHaveText('₹5,000.00');
  await expect(page.locator('p:has-text("Pending Expenses") + p')).toHaveText('₹2,000.00');
});

test('EXP-07: Delete an expense shows confirmation and updates totals', async ({ page }) => {
  await api('/api/expenses', {
    method: 'POST',
    token: adminToken,
    body: { title: 'Cloud Server', category: 'Hosting', amount: 5000, expenseDate: '2026-12-20', paidDate: '2026-12-20', status: 'Paid', paymentMethod: 'UPI' },
  });

  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/expenses`);
  await expect(page.getByText('Cloud Server')).toBeVisible();
  await expect(page.locator('p:has-text("Paid Expenses") + p')).toHaveText('₹5,000.00');

  let dialogMessage = '';
  page.once('dialog', async (dialog) => {
    dialogMessage = dialog.message();
    await dialog.accept();
  });

  await page.locator('button[title="Delete expense"]').first().click();
  await expect(page.getByText('Cloud Server')).toHaveCount(0);
  expect(dialogMessage).toContain('Delete expense');
  await expect(page.locator('p:has-text("Paid Expenses") + p')).toHaveText('₹0.00');
});

// ==================== 3. PROJECT PAYMENTS (UI) ====================

test('PRJ-01, PRJ-02, PRJ-03: 30/40/30 split once & twice, and mismatched sum disables Save with difference', async ({ page }) => {
  await query(
    `INSERT INTO projects (name, client_name, start_date, costing, status)
     VALUES ('New', '', '2026-12-01', 120000.00, 'In Progress')`
  );

  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/project-payments`);
  await expect(page.getByText('New', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Set Schedule' }).click();
  await page.getByPlaceholder('Client / Company').fill('Acme Corp');

  // PRJ-01: Click split once
  await page.getByRole('button', { name: 'Use 30 / 40 / 30 split' }).click();
  const nameInputs = page.locator('input[placeholder="Advance / Milestone 1"]');
  const amtInputs = page.locator('input[placeholder="Amount"]');
  await expect(nameInputs).toHaveCount(3);
  await expect(nameInputs.nth(0)).toHaveValue('Advance');
  await expect(amtInputs.nth(0)).toHaveValue('36000.00');
  await expect(nameInputs.nth(1)).toHaveValue('Milestone 1');
  await expect(amtInputs.nth(1)).toHaveValue('48000.00');
  await expect(nameInputs.nth(2)).toHaveValue('Final Payment');
  await expect(amtInputs.nth(2)).toHaveValue('36000.00');

  // PRJ-02: Click split twice -> still 3 rows, exact match
  await page.getByRole('button', { name: 'Use 30 / 40 / 30 split' }).click();
  await expect(nameInputs).toHaveCount(3);
  await expect(page.getByText('Milestones Sum: ₹1,20,000.00 / Contract: ₹1,20,000.00')).toBeVisible();
  await expect(page.getByText('Exact match')).toBeVisible();

  // PRJ-03: Below Contract Value -> disabled & shows difference
  const saveBtn = page.getByRole('button', { name: 'Save Schedule' });
  await amtInputs.nth(0).fill('30000');
  await expect(saveBtn).toBeDisabled();
  await expect(page.getByText('Short by ₹6,000.00')).toBeVisible();

  // PRJ-03: Above Contract Value -> disabled & shows difference
  await amtInputs.nth(0).fill('40000');
  await expect(saveBtn).toBeDisabled();
  await expect(page.getByText('Over by ₹4,000.00')).toBeVisible();
});

test('PRJ-09 & PRJ-10: Edit/delete payment confirmation, recalculate, restore & receipt modal', async ({ page }) => {
  const pRes = await query(
    `INSERT INTO projects (name, client_name, start_date, costing, status)
     VALUES ('New', 'Acme Corp', '2026-12-01', 120000.00, 'In Progress')`
  );
  const pid = pRes.insertId;
  const sched = await api(`/api/project-payments/${pid}/schedule`, {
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
  await api(`/api/project-payments/${pid}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: sched.data.milestones[0]._id, amount: 36000, paymentDate: '2026-12-01', paymentMethod: 'Bank Transfer', transactionRef: 'UTR-ADV-1' },
  });
  await api(`/api/project-payments/${pid}/payments`, {
    method: 'POST',
    token: adminToken,
    body: { milestoneId: sched.data.milestones[1]._id, amount: 10000, paymentDate: '2026-12-16', paymentMethod: 'UPI', transactionRef: 'UPI-M1-1' },
  });

  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/project-payments`);
  await page.getByText('New', { exact: true }).click();
  await expect(page.getByText('Payment History (2)')).toBeVisible();

  // PRJ-10: Open receipt modal for Milestone 1 payment (10,000)
  const receiptBtns = page.locator('button[title="View / Print Receipt"]');
  const m1Row = page.locator('tr', { hasText: 'UPI-M1-1' });
  await m1Row.locator('button[title="View / Print Receipt"]').click();
  await expect(page.getByText('Official Payment Receipt')).toBeVisible();
  const receiptModal = page.locator('div', { hasText: 'Official Payment Receipt' }).last();
  await expect(page.getByText('Acme Corp').last()).toBeVisible();
  await expect(page.getByText('New').last()).toBeVisible();
  await expect(page.getByText('₹10,000.00').last()).toBeVisible();
  await expect(page.getByText('16 Dec 2026').last()).toBeVisible();
  await expect(page.getByText('UPI-M1-1').last()).toBeVisible();
  await expect(page.getByText(/RVP-2026-\d{4}/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // PRJ-09: Edit payment with confirmation
  let editDialogMsg = '';
  page.once('dialog', async (d) => {
    editDialogMsg = d.message();
    await d.accept();
  });
  await m1Row.locator('button[title="Edit payment"]').click();
  expect(editDialogMsg).toContain('edit payment receipt');
  const amtField = page.locator('form input[type="number"]');
  await amtField.fill('15000');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  // Wait for updated totals in detail modal
  await expect(page.locator('p:has-text("Total Received") + p').last()).toHaveText('₹51,000.00');
  await expect(page.locator('p:has-text("Outstanding Balance") + p').last()).toHaveText('₹69,000.00');

  // PRJ-09: Delete payment with confirmation
  let delDialogMsg = '';
  page.once('dialog', async (d) => {
    delDialogMsg = d.message();
    await d.accept();
  });
  await page.locator('tr', { hasText: 'UPI-M1-1' }).locator('button[title="Delete payment"]').click();
  expect(delDialogMsg).toContain('Delete payment receipt');
  await expect(page.locator('p:has-text("Total Received") + p').last()).toHaveText('₹36,000.00');
  await expect(page.locator('p:has-text("Outstanding Balance") + p').last()).toHaveText('₹84,000.00');

  // Restore original 10,000 payment
  await page.getByRole('button', { name: 'Record Payment' }).last().click();
  await page.locator('form input[type="number"]').fill('10000');
  await page.locator('form input[type="date"]').fill('2026-12-16');
  await page.getByPlaceholder('UTR / Cheque / Ref #').fill('UPI-M1-1');
  await page.getByRole('button', { name: 'Record & Generate Receipt' }).click();
  // Close auto-opened receipt modal
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('p:has-text("Total Received") + p').last()).toHaveText('₹46,000.00');
  await expect(page.locator('p:has-text("Outstanding Balance") + p').last()).toHaveText('₹74,000.00');
  expect(await receiptBtns.count()).toBe(2);
  expect(receiptModal).toBeTruthy();
});

// ==================== 4. DASHBOARD (UI) ====================

test('DSH-02: November 2026 shows Revenue ₹0.00 and Net Loss -₹1,000.00 in red', async ({ page }) => {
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
  await api('/api/payments', {
    method: 'POST',
    token: adminToken,
    body: { employeeId: emp.employeeId, paymentMonth: '2026-12', baseSalary: 3500, status: 'Paid', paymentDate: '2026-12-10' },
  });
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

  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await expect(page.getByText('Finance Summary')).toBeVisible();

  await page.locator('input[type="month"]').fill('2026-11');
  const revEl = page.locator('p:has-text("Total Revenue") + p');
  const lossEl = page.locator('p:has-text("Net Loss") + p');
  await expect(revEl).toHaveText('₹0.00');
  await expect(lossEl).toHaveText('-₹1,000.00');

  const color = await lossEl.evaluate((el) => getComputedStyle(el).color);
  // Expect red-700 rgb(185, 28, 28)
  const [r, g, b] = color.match(/\d+/g).map(Number);
  expect(r).toBeGreaterThan(150);
  expect(g).toBeLessThan(80);
  expect(b).toBeLessThan(80);
});

// ==================== 5. CHAT SOUND (UI + SOCKET.IO) ====================

const createDirectConvBetweenAdminAndEmp = async () => {
  const adminMe = await api('/api/auth/me', { token: adminToken });
  const convRes = await api('/api/chat/conversations/direct', {
    method: 'POST',
    token: empToken,
    body: { recipientUserId: adminMe.data.user.id },
  });
  expect(convRes.status).toBe(200);
  return convRes.data._id;
};

test('CHT-01: Receiving a new message from another user plays sound once', async ({ page }) => {
  const convId = await createDirectConvBetweenAdminAndEmp();
  await installAudioSpy(page);
  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/messages`);
  await page.waitForTimeout(500);

  // User gesture to ensure audio unlock
  await page.locator('h1', { hasText: 'Messages' }).click();
  await page.evaluate(() => {
    window.__soundEvents = [];
  });

  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'Hello from Alice!' },
  });

  await expect(page.getByText('Hello from Alice!').first()).toBeVisible();
  await page.waitForTimeout(400);
  expect(await getBeepCount(page)).toBe(1);
});

test('CHT-02: Sending your own message plays no sound', async ({ page }) => {
  await createDirectConvBetweenAdminAndEmp();
  await installAudioSpy(page);
  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/messages`);
  await expect(page.getByPlaceholder(/Message /)).toBeVisible();

  await page.evaluate(() => {
    window.__soundEvents = [];
  });

  await page.getByPlaceholder(/Message /).fill('My own message');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('My own message').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await getBeepCount(page)).toBe(0);
});

test('CHT-03: Reloading a chat with old messages plays no sound', async ({ page }) => {
  const convId = await createDirectConvBetweenAdminAndEmp();
  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'Old message 1' },
  });
  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'Old message 2' },
  });

  await installAudioSpy(page);
  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/messages`);
  await expect(page.getByText('Old message 2').first()).toBeVisible();

  await page.evaluate(() => {
    window.__soundEvents = [];
  });
  await page.reload();
  await expect(page.getByText('Old message 2').first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await getBeepCount(page)).toBe(0);
});

test('CHT-04: Mute, reload, receive a message -> stays muted and plays no sound', async ({ page }) => {
  const convId = await createDirectConvBetweenAdminAndEmp();
  await installAudioSpy(page);
  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/messages`);
  await expect(page.getByRole('button', { name: 'Sound On' })).toBeVisible();

  await page.getByRole('button', { name: 'Sound On' }).click();
  await expect(page.getByRole('button', { name: 'Muted' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('renvora_notif_sound'))).toBe('false');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Muted' })).toBeVisible();
  await page.evaluate(() => {
    window.__soundEvents = [];
  });

  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'Should stay silent' },
  });
  await expect(page.getByText('Should stay silent').first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await getBeepCount(page)).toBe(0);
});

test('CHT-05: Receiving 5 messages at once plays only one sound', async ({ page }) => {
  const convId = await createDirectConvBetweenAdminAndEmp();
  await installAudioSpy(page);
  await loginInBrowser(page, 'TestAdmin1', 'TestPassword1');
  await page.goto(`${APP_BASE}/messages`);
  await page.locator('h1', { hasText: 'Messages' }).click();
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window.__soundEvents = [];
  });

  await Promise.all(
    [1, 2, 3, 4, 5].map((i) =>
      api(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        token: empToken,
        body: { body: `Burst msg ${i}` },
      })
    )
  );

  await expect(page.getByText('Burst msg 5').first()).toBeVisible();
  await page.waitForTimeout(600);
  expect(await getBeepCount(page)).toBe(1);
});

test('CHT-06: Receiving before any click causes no crash and sound works after first interaction', async ({ page }) => {
  const convId = await createDirectConvBetweenAdminAndEmp();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await installAudioSpy(page, { simulateAutoplayBlock: true });
  await page.clock.setFixedTime(new Date(FROZEN_ISO));

  // Inject auth session directly so we load /messages with ZERO prior clicks on the page
  await page.goto(`${APP_BASE}/login`);
  await page.evaluate(
    async ({ token, apiBase }) => {
      const me = await fetch(`${apiBase}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then((r) => r.json());
      localStorage.setItem('authToken', token);
      localStorage.setItem('user', JSON.stringify(me.user));
    },
    { token: adminToken, apiBase: API_BASE }
  );

  await page.goto(`${APP_BASE}/messages`);
  await expect(page.locator('h1', { hasText: 'Messages' })).toBeVisible();
  await page.waitForTimeout(400);

  // Message arrives BEFORE any click/gesture on the page
  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'Before interaction msg' },
  });
  await expect(page.getByText('Before interaction msg').first()).toBeVisible();
  await page.waitForTimeout(300);
  expect(pageErrors).toHaveLength(0);

  // Now perform the first user interaction and advance clock past the 1500ms burst cooldown
  await page.locator('h1', { hasText: 'Messages' }).click();
  await page.clock.setFixedTime(new Date(Date.parse(FROZEN_ISO) + 5000));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__soundEvents = [];
  });

  await api(`/api/chat/conversations/${convId}/messages`, {
    method: 'POST',
    token: empToken,
    body: { body: 'After interaction msg' },
  });
  await expect(page.getByText('After interaction msg').first()).toBeVisible();
  await page.waitForTimeout(400);
  expect(await getBeepCount(page)).toBe(1);
});

// ==================== 6. SECURITY (UI) ====================

test('SEC-01: Employee opening finance pages is denied / redirected away', async ({ page }) => {
  await loginInBrowser(page, 'EMP-001', 'EmpPassword1');

  for (const path of ['/expenses', '/project-payments', '/payments', '/']) {
    await page.goto(`${APP_BASE}${path}`);
    await page.waitForURL((url) => url.pathname === '/my-attendance', { timeout: 5000 });
    await expect(page.getByText('Finance Summary')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Expenses' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Project Payments' })).toHaveCount(0);
  }
});

// ==================== 7. TASK SOLUTION (UI) ====================

test('TSK-02: Employee marking task Done must enter solution and View button displays it', async ({ page }) => {
  const created = await api('/api/tasks', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'Implement Task Solution UI',
      description: 'Require solution note when completing a task',
      assignedTo: emp.employeeId,
      status: 'In Progress',
    },
  });
  expect(created.status).toBe(201);

  await loginInBrowser(page, 'EMP-001', 'EmpPassword1');
  await page.goto(`${APP_BASE}/my-tasks`);
  await expect(page.getByText('Implement Task Solution UI')).toBeVisible();

  // Select Done in the row status dropdown -> opens compulsory Solution modal
  const row = page.locator('tr', { hasText: 'Implement Task Solution UI' });
  // Forward-only check: "Todo" must NOT be available while status is "In Progress"
  await expect(row.locator('select option')).toHaveText(['In Progress', 'Review', 'Done']);
  await row.locator('select').selectOption('Done');
  await expect(page.getByText('Mark Task as Done — Solution Implemented')).toBeVisible();

  const solInput = page.getByPlaceholder(/Explain the solution you implemented/);
  await expect(solInput).toBeVisible();
  await solInput.fill('Added solution column, API validation, modal prompt, and View display.');
  await page.getByRole('button', { name: 'Mark as Done' }).click();

  await expect(page.getByText('Mark Task as Done — Solution Implemented')).toHaveCount(0);
  // Once Done, employee sees locked status badge (no dropdown to go back)
  await expect(row.locator('select')).toHaveCount(0);
  await expect(row.getByText('Done', { exact: true })).toBeVisible();

  // Open View modal and verify solution is displayed
  await row.locator('button[title="View full requirement"]').click();
  await expect(page.getByText('Solution Implemented', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Added solution column, API validation, modal prompt, and View display.')
  ).toBeVisible();
});
