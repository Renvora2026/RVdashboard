// Isolated test Express + Socket.IO server pointing strictly at employee_management_test
// Uses dynamic imports so env overrides (MYSQL_DATABASE, UPLOAD_DIR, FrozenDate) ALWAYS execute first!
import path from 'path';
import fs from 'fs';
import http from 'http';
import { fileURLToPath } from 'url';
import dotenv from '../backend/node_modules/dotenv/lib/main.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export const TEST_DB_NAME = 'employee_management_test';
export const FROZEN_ISO = '2026-12-25T10:00:00.000Z'; // 25 Dec 2026, 15:30 IST
export const FROZEN_MS = Date.parse(FROZEN_ISO);
export const TEST_UPLOAD_ROOT = path.join(__dirname, '.tmp_uploads');

// Load local MySQL host/user/password, then strictly override DB and upload paths
dotenv.config({ path: path.join(rootDir, 'backend', '.env') });
process.env.MYSQL_DATABASE = TEST_DB_NAME;
process.env.UPLOAD_DIR = path.join(TEST_UPLOAD_ROOT, 'chat');
process.env.DEFAULT_ADMIN_ID = 'TestAdmin1';
process.env.DEFAULT_ADMIN_EMAIL = 'testadmin@renvora.local';
process.env.DEFAULT_ADMIN_PASSWORD = 'TestPassword1';
process.env.DEFAULT_ADMIN_NAME = 'Test Admin';
process.env.JWT_SECRET = 'renvora-test-secret-only';

// Freeze Date so all backend getIndiaDateString() / new Date() calls see 25 Dec 2026
const RealDate = Date;
class FrozenDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(FROZEN_MS);
    else super(...args);
  }
  static now() {
    return FROZEN_MS;
  }
  static parse(str) {
    return RealDate.parse(str);
  }
  static UTC(...args) {
    return RealDate.UTC(...args);
  }
}
globalThis.Date = FrozenDate;

import express from '../backend/node_modules/express/index.js';
import cors from '../backend/node_modules/cors/lib/index.js';
import jwt from '../backend/node_modules/jsonwebtoken/index.js';
import bcrypt from '../backend/node_modules/bcryptjs/index.js';
import { Server } from '../backend/node_modules/socket.io/dist/index.js';

let dbMod;
let authMod;

const loadBackendModules = async () => {
  if (dbMod) return;
  dbMod = await import('../backend/config/db.js');
  authMod = await import('../backend/middleware/auth.js');
};

export const dbQuery = async (sql, params = []) => {
  await loadBackendModules();
  return dbMod.query(sql, params);
};

export const assertTestDb = async () => {
  await loadBackendModules();
  const rows = await dbMod.query('SELECT DATABASE() AS db');
  if (rows[0]?.db !== TEST_DB_NAME) {
    throw new Error(`SAFETY ABORT: connected to "${rows[0]?.db}", expected "${TEST_DB_NAME}"`);
  }
};

export const resetTestData = async () => {
  await assertTestDb();
  const tables = [
    'message_receipts',
    'messages',
    'conversation_participants',
    'conversations',
    'notifications',
    'project_payments',
    'project_milestones',
    'expenses',
    'monthly_payments',
    'project_members',
    'tasks',
    'projects',
    'attendance',
    'leaves',
    'admin_login_otps',
    'users',
    'employees',
  ];
  await dbMod.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of tables) {
    await dbMod.query(`TRUNCATE TABLE \`${t}\``);
  }
  await dbMod.query('SET FOREIGN_KEY_CHECKS = 1');

  const adminUser = await authMod.ensureDefaultAdmin();
  return { adminUser };
};

export const seedEmployeeUser = async ({ code, name, email, salary = 0, password = 'EmpPassword1' }) => {
  await assertTestDb();
  const empRes = await dbMod.query(
    `INSERT INTO employees (employee_code, name, email, phone, department, role, employment_type, salary, joining_date, address, status)
     VALUES (?, ?, ?, '9999999999', 'Engineering', 'Developer', 'Full-Time', ?, '2026-01-01', 'Test Address', 'active')`,
    [code, name, email, salary]
  );
  const hash = await bcrypt.hash(password, 10);
  const userRes = await dbMod.query(
    `INSERT INTO users (name, email, password, role, employee_id, is_active)
     VALUES (?, ?, ?, 'employee', ?, 1)`,
    [name, email, hash, empRes.insertId]
  );
  return { employeeId: empRes.insertId, userId: userRes.insertId, code, password };
};

export const startTestServer = async (port = 0) => {
  fs.mkdirSync(path.join(TEST_UPLOAD_ROOT, 'chat'), { recursive: true });
  fs.mkdirSync(path.join(TEST_UPLOAD_ROOT, 'receipts'), { recursive: true });

  await loadBackendModules();
  await dbMod.initDatabase();
  await assertTestDb();

  const [
    authRoutes,
    employeeRoutes,
    projectRoutes,
    paymentRoutes,
    expenseRoutes,
    projectPaymentRoutes,
    financeRoutes,
    chatRoutes,
    notificationRoutes,
    aiRoutes,
    attendanceRoutes,
    leaveRoutes,
    taskRoutes,
    settingsRoutes,
  ] = await Promise.all([
    import('../backend/routes/authRoutes.js').then((m) => m.default),
    import('../backend/routes/employeeRoutes.js').then((m) => m.default),
    import('../backend/routes/projectRoutes.js').then((m) => m.default),
    import('../backend/routes/paymentRoutes.js').then((m) => m.default),
    import('../backend/routes/expenseRoutes.js').then((m) => m.default),
    import('../backend/routes/projectPaymentRoutes.js').then((m) => m.default),
    import('../backend/routes/financeRoutes.js').then((m) => m.default),
    import('../backend/routes/chatRoutes.js').then((m) => m.default),
    import('../backend/routes/notificationRoutes.js').then((m) => m.default),
    import('../backend/routes/aiRoutes.js').then((m) => m.default),
    import('../backend/routes/attendanceRoutes.js').then((m) => m.default),
    import('../backend/routes/leaveRoutes.js').then((m) => m.default),
    import('../backend/routes/taskRoutes.js').then((m) => m.default),
    import('../backend/routes/settingsRoutes.js').then((m) => m.default),
  ]);

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });
  const onlineUserCounts = new Map();
  app.set('io', io);
  app.set('onlineUserCounts', onlineUserCounts);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Auth required'));
      const decoded = jwt.verify(token, authMod.getJwtSecret());
      const rows = await dbMod.query('SELECT id, name, role, is_active FROM users WHERE id = ? LIMIT 1', [
        decoded.userId,
      ]);
      if (!rows[0] || !rows[0].is_active) return next(new Error('Invalid user'));
      socket.user = { id: String(rows[0].id), name: rows[0].name, role: rows[0].role };
      next();
    } catch {
      next(new Error('Auth failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
  });

  app.use(cors({ origin: '*' }));
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/employees', employeeRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/leaves', leaveRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/project-payments', projectPaymentRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.get('/api/health', (_req, res) => res.json({ ok: true, db: TEST_DB_NAME }));

  // Handle Multer / route errors cleanly as JSON
  app.use((err, _req, res, _next) => {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 400 : err.statusCode || 400;
    res.status(status).json({ message: err.message || 'Request failed' });
  });

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const stop = async () => {
    await new Promise((resolve) => io.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
    await dbMod.getPool().end();
  };

  return { baseUrl, stop, io, app };
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.TEST_PORT || 5055);
  const { baseUrl } = await startTestServer(port);
  console.log(`TEST SERVER READY at ${baseUrl} (DB=${TEST_DB_NAME}, TODAY=2026-12-25)`);
}
