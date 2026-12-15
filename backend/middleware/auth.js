import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

export const isMobileRequest = (req) => {
  const platformHeader = String(req?.headers?.['x-client-platform'] || '').toLowerCase();
  if (platformHeader === 'mobile') return true;
  const ua = String(req?.headers?.['user-agent'] || '');
  return /(Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|RenvoraMobileApp)/i.test(
    ua
  );
};

export const getJwtSecret = () => process.env.JWT_SECRET || 'renvora-ems-dev-secret-key';

export const signToken = (user) =>
  jwt.sign(
    {
      purpose: 'session',
      userId: String(user.id),
      role: user.role,
      employeeId: user.employee_id ? String(user.employee_id) : null,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );

const signScopedToken = (payload, expiresIn = '10m') =>
  jwt.sign(payload, getJwtSecret(), { expiresIn });

const verifyScopedToken = (token, expectedPurpose) => {
  const decoded = jwt.verify(token, getJwtSecret());
  if (decoded.purpose !== expectedPurpose || !decoded.userId || !decoded.challengeId) {
    throw new Error('Invalid verification token');
  }
  return decoded;
};

export const signOtpChallengeToken = ({ userId, challengeId }) =>
  signScopedToken({
    purpose: 'admin_otp_pending',
    userId: String(userId),
    challengeId: String(challengeId),
  });

export const verifyOtpChallengeToken = (token) =>
  verifyScopedToken(token, 'admin_otp_pending');

export const signPasswordResetToken = ({ userId, challengeId }) =>
  signScopedToken({
    purpose: 'password_reset_verified',
    userId: String(userId),
    challengeId: String(challengeId),
  });

export const verifyPasswordResetToken = (token) =>
  verifyScopedToken(token, 'password_reset_verified');

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, getJwtSecret());
    if (decoded.purpose && decoded.purpose !== 'session') {
      return res.status(401).json({ message: 'Complete OTP verification to continue' });
    }
    const rows = await query(
      'SELECT id, name, email, role, employee_id, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.userId]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid or inactive user session' });
    }

    if (user.role !== 'admin' && isMobileRequest(req)) {
      return res.status(403).json({
        code: 'MOBILE_ADMIN_ONLY',
        message:
          'Mobile access is restricted to Administrators only. Please use a desktop or laptop browser.',
      });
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
  const rawEmail = (process.env.DEFAULT_ADMIN_EMAIL || '').trim().toLowerCase();
  const rawPassword = process.env.DEFAULT_ADMIN_PASSWORD || '';
  if (!rawEmail || !rawPassword) {
    return null;
  }

  const adminName = (process.env.DEFAULT_ADMIN_NAME || 'Admin User').trim();
  const existing = await query("SELECT * FROM users WHERE role = 'admin' AND email = ? LIMIT 1", [
    rawEmail,
  ]);

  if (!existing.length) {
    const hashed = await bcrypt.hash(rawPassword, 10);
    const result = await query(
      'INSERT INTO users (name, email, password, role, is_active) VALUES (?, ?, ?, ?, ?)',
      [adminName, rawEmail, hashed, 'admin', 1]
    );
    console.log(`Seeded admin account from env: ${rawEmail}`);
    const created = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [result.insertId]);
    return created[0] || null;
  }

  const adminUser = existing[0];
  if (!adminUser.is_active) {
    await query('UPDATE users SET is_active = 1 WHERE id = ?', [adminUser.id]);
    const updated = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [adminUser.id]);
    return updated[0] || adminUser;
  }

  return adminUser;
};
