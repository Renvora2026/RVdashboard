import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config();

import { initDatabase, query } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import projectPaymentRoutes from './routes/projectPaymentRoutes.js';
import financeRoutes from './routes/financeRoutes.js';
import chatRoutes, { markUserMessagesDelivered } from './routes/chatRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { ensureDefaultAdmin, getJwtSecret, isMobileRequest } from './middleware/auth.js';

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : '*';

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

const onlineUserCounts = new Map();
app.set('io', io);
app.set('onlineUserCounts', onlineUserCounts);

// Authenticate Socket.IO connections with the same JWT and join ONLY the user's private room
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));

    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.purpose && decoded.purpose !== 'session') {
      return next(new Error('Authentication failed'));
    }
    const rows = await query(
      'SELECT id, name, role, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.userId]
    );
    const user = rows[0];
    if (!user || !user.is_active) return next(new Error('Invalid or inactive user'));
    if (user.role !== 'admin' && isMobileRequest(socket.handshake)) {
      return next(new Error('Mobile access is restricted to Administrators only'));
    }

    socket.user = { id: String(user.id), name: user.name, role: user.role };
    next();
  } catch (err) {
    next(new Error('Authentication failed'));
  }
});

io.on('connection', async (socket) => {
  const userId = socket.user.id;
  socket.join(`user:${userId}`);

  const prevCount = onlineUserCounts.get(userId) || 0;
  onlineUserCounts.set(userId, prevCount + 1);
  if (prevCount === 0) {
    io.emit('chat:presence', { userId, online: true });
  }

  try {
    await markUserMessagesDelivered(Number(userId), io);
  } catch (err) {
    console.error('Delivery receipt sync error:', err.message);
  }

  socket.on('disconnect', () => {
    const current = onlineUserCounts.get(userId) || 0;
    if (current <= 1) {
      onlineUserCounts.delete(userId);
      io.emit('chat:presence', { userId, online: false });
    } else {
      onlineUserCounts.set(userId, current - 1);
    }
  });
});

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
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

app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    const uploadDir = process.env.UPLOAD_DIR
      ? path.resolve(process.env.UPLOAD_DIR)
      : path.resolve(__dirname, 'uploads', 'chat');
    let storageReady = false;
    try {
      fs.accessSync(uploadDir, fs.constants.R_OK | fs.constants.W_OK);
      storageReady = true;
    } catch {
      storageReady = false;
    }
    res.status(200).json({
      message: 'Server is running',
      database: 'mysql',
      storageReady,
    });
  } catch (error) {
    res.status(500).json({ message: 'Database health check failed', error: error.message });
  }
});

// Keep JSON 404 for unknown /api routes
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Serve built React frontend in single-app production (e.g., Hostinger Node.js App)
const frontendDistDir = process.env.FRONTEND_DIST_DIR
  ? path.resolve(process.env.FRONTEND_DIST_DIR)
  : path.resolve(__dirname, '..', 'frontend', 'dist');

const shouldServeFrontend =
  process.env.SERVE_FRONTEND === 'true' ||
  (process.env.NODE_ENV === 'production' && process.env.SERVE_FRONTEND !== 'false');

if (shouldServeFrontend && fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Something went wrong!', error: err.message });
});

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

const initializeDatabase = async () => {
  try {
    await initDatabase();
    await ensureDefaultAdmin();
  } catch (error) {
    console.error('MySQL initialization failed:', error.message);
  }
};

server.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  initializeDatabase();
});

export default app;
