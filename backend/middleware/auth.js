import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

export const getJwtSecret = () => process.env.JWT_SECRET || 'renvora-ems-dev-secret-key';

export const signToken = (user) =>
  jwt.sign(
    {
      userId: String(user.id),
      role: user.role,
      employeeId: user.employee_id ? String(user.employee_id) : null,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());
    const rows = await query(
      'SELECT id, name, email, role, employee_id, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.userId]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid or inactive user session' });
    }

    req.user = {
      id: user.id,
      userId: String(user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      employeeId: user.employee_id ? String(user.employee_id) : null,
    };

    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired authentication token' });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'Forbidden: insufficient permissions' });
  }
  next();
};

export const ensureDefaultAdmin = async () => {
  const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [adminEmail]);
  if (!existing.length) {
    const hashed = await bcrypt.hash(process.env.DEFAULT_ADMIN_PASSWORD || 'password', 10);
    await query(
      'INSERT INTO users (name, email, password, role, is_active) VALUES (?, ?, ?, ?, ?)',
      ['Admin User', adminEmail, hashed, 'admin', 1]
    );
    console.log(`Seeded default admin account: ${adminEmail}`);
  }
};
