import crypto from 'crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import {
  authenticate,
  ensureDefaultAdmin,
  getJwtSecret,
  requireRole,
  signOtpChallengeToken,
  signToken,
  verifyOtpChallengeToken,
} from '../middleware/auth.js';
import { mapEmployee } from '../utils/serializers.js';
import { isBrevoConfigured, sendAdminOtpEmail } from '../utils/brevoMailer.js';

const router = express.Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 25 * 1000;

const serializeUser = (user, employee = null) => ({
  id: String(user.id),
  name: user.name,
  email: user.email,
  role: user.role,
  employeeId: user.employee_id ? String(user.employee_id) : null,
  employee,
});

const hashOtp = (userId, otp) =>
  crypto.createHmac('sha256', getJwtSecret()).update(`${userId}:${otp}`).digest('hex');

const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email).split('@');
  if (!domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(local.length - 2, 2))}@${domain}`;
};

const createAndSendAdminOtp = async (user, targetEmail) => {
  if (!isBrevoConfigured()) {
    const err = new Error('Brevo email service is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL.');
    err.statusCode = 500;
    throw err;
  }

  const recipientEmail = (targetEmail || user.email || '').trim().toLowerCase();
  const now = Date.now();
  await query('UPDATE admin_login_otps SET used_at_ms = ? WHERE user_id = ? AND used_at_ms IS NULL', [
    now,
    user.id,
  ]);

  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(user.id, otp);
  const expiresAtMs = now + OTP_TTL_MS;

  const insertResult = await query(
    'INSERT INTO admin_login_otps (user_id, otp_hash, attempts, expires_at_ms) VALUES (?, ?, 0, ?)',
    [user.id, otpHash, expiresAtMs]
  );

  const challengeId = insertResult.insertId;
  try {
    await sendAdminOtpEmail({
      toEmail: recipientEmail,
      toName: user.name,
      otp,
      expiresInMinutes: Math.round(OTP_TTL_MS / 60000),
    });
  } catch (mailError) {
    await query('UPDATE admin_login_otps SET used_at_ms = ? WHERE id = ?', [Date.now(), challengeId]);
    const err = new Error(`Failed to send OTP email: ${mailError.message}`);
    err.statusCode = 502;
    throw err;
  }

  const challengeToken = signOtpChallengeToken({ userId: user.id, challengeId });
  return {
    requiresOtp: true,
    challengeToken,
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    maskedEmail: maskEmail(recipientEmail),
  };
};

const getAdminEnvConfig = () => {
  const envAdminEmail = (process.env.DEFAULT_ADMIN_EMAIL || '').trim().toLowerCase();
  const envAdminId = (process.env.DEFAULT_ADMIN_ID || '').trim().toLowerCase();
  return {
    envAdminEmail,
    expectedAdminId: envAdminId || envAdminEmail,
  };
};

const verifyAdminOtpChallenge = async (challengeToken, otp) => {
  const normalizedOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(normalizedOtp)) {
    return { status: 400, message: 'Enter a valid 6-digit OTP code' };
  }

  let decoded;
  try {
    decoded = verifyOtpChallengeToken(challengeToken);
  } catch {
    return { status: 401, message: 'Verification session expired. Please request a new OTP.' };
  }

  const otpRows = await query('SELECT * FROM admin_login_otps WHERE id = ? AND user_id = ? LIMIT 1', [
    decoded.challengeId,
    decoded.userId,
  ]);
  const record = otpRows[0];

  if (!record || record.used_at_ms !== null) {
    return { status: 401, message: 'OTP is no longer valid. Please request a new OTP.' };
  }

  if (Date.now() > Number(record.expires_at_ms)) {
    return { status: 401, message: 'OTP has expired. Please request a new code.' };
  }

  if (Number(record.attempts) >= OTP_MAX_ATTEMPTS) {
    return { status: 401, message: 'Too many incorrect OTP attempts. Please request a new OTP.' };
  }

  const expectedHash = hashOtp(decoded.userId, normalizedOtp);
  const isValid =
    record.otp_hash.length === expectedHash.length &&
    crypto.timingSafeEqual(Buffer.from(record.otp_hash, 'utf8'), Buffer.from(expectedHash, 'utf8'));

  if (!isValid) {
    const nextAttempts = Number(record.attempts) + 1;
    await query('UPDATE admin_login_otps SET attempts = ? WHERE id = ?', [nextAttempts, record.id]);
    const remaining = Math.max(OTP_MAX_ATTEMPTS - nextAttempts, 0);
    return {
      status: 401,
      message:
        remaining > 0
          ? `Invalid OTP code (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`
          : 'Too many incorrect OTP attempts. Please request a new OTP.',
    };
  }

  const updateRes = await query(
    'UPDATE admin_login_otps SET used_at_ms = ? WHERE id = ? AND used_at_ms IS NULL',
    [Date.now(), record.id]
  );
  if (!updateRes.affectedRows) {
    return { status: 401, message: 'OTP has already been used. Please request a new OTP.' };
  }

  const users = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [decoded.userId]);
  const user = users[0];
  if (!user || !user.is_active || user.role !== 'admin') {
    return { status: 403, message: 'Admin account is inactive or unauthorized' };
  }

  return { user };
};

// POST /api/auth/login
// - Admin: hidden Admin ID + Password -> immediate JWT (no OTP on regular login)
// - Employees: Employee ID (employee_code) + Password -> immediate JWT
router.post('/login', async (req, res) => {
  try {
    const rawId = req.body.employeeId ?? req.body.identifier ?? req.body.email ?? '';
    const password = req.body.password ?? '';
    const identifier = String(rawId).trim();

    if (!identifier || !password) {
      return res.status(400).json({ message: 'Employee ID and password are required' });
    }

    const normalizedId = identifier.toLowerCase();
    const { envAdminEmail, expectedAdminId } = getAdminEnvConfig();

    // 1. Hidden Admin login (direct login with Admin ID + password)
    if (expectedAdminId && normalizedId === expectedAdminId) {
      if (!envAdminEmail) {
        return res.status(401).json({ message: 'Invalid Employee ID or password' });
      }

      const adminUser = await ensureDefaultAdmin();
      if (!adminUser || !adminUser.is_active) {
        return res.status(401).json({ message: 'Invalid Employee ID or password' });
      }

      const isMatch = await bcrypt.compare(password, adminUser.password);
      if (!isMatch) {
        return res.status(401).json({ message: 'Invalid Employee ID or password' });
      }

      const token = signToken(adminUser);
      return res.status(200).json({
        token,
        user: serializeUser(adminUser, null),
      });
    }

    // 2. Employee login (Employee ID + Password only)
    const empRows = await query(
      'SELECT * FROM employees WHERE LOWER(employee_code) = ? LIMIT 1',
      [normalizedId]
    );
    const employeeRow = empRows[0];
    if (!employeeRow) {
      return res.status(401).json({ message: 'Invalid Employee ID or password' });
    }

    if (employeeRow.status === 'inactive') {
      return res.status(403).json({ message: 'Employee account is inactive. Contact HR/Admin.' });
    }

    const userRows = await query(
      "SELECT * FROM users WHERE employee_id = ? AND role = 'employee' LIMIT 1",
      [employeeRow.id]
    );
    const user = userRows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid Employee ID or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid Employee ID or password' });
    }

    const token = signToken(user);
    res.status(200).json({
      token,
      user: serializeUser(user, mapEmployee(employeeRow)),
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/auth/forgot-password — Sends Brevo OTP ONLY for the hidden Admin ID
router.post('/forgot-password', async (req, res) => {
  try {
    const rawId = req.body.employeeId ?? req.body.identifier ?? req.body.email ?? '';
    const identifier = String(rawId).trim().toLowerCase();
    if (!identifier) {
      return res.status(400).json({ message: 'Employee ID is required' });
    }

    const { envAdminEmail, expectedAdminId } = getAdminEnvConfig();
    if (!expectedAdminId || identifier !== expectedAdminId || !envAdminEmail) {
      return res.status(400).json({
        message: 'Please contact your Admin to reset your portal password.',
      });
    }

    const adminUser = await ensureDefaultAdmin();
    if (!adminUser || !adminUser.is_active) {
      return res.status(400).json({
        message: 'Please contact your Admin to reset your portal password.',
      });
    }

    const challenge = await createAndSendAdminOtp(adminUser, envAdminEmail);
    res.status(200).json(challenge);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// POST /api/auth/reset-password — Verifies Brevo OTP and updates Admin password
router.post('/reset-password', async (req, res) => {
  try {
    const { challengeToken, otp, newPassword } = req.body;
    if (!challengeToken || !otp || !newPassword) {
      return res.status(400).json({
        message: 'Verification token, 6-digit OTP, and new password are required',
      });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    const verification = await verifyAdminOtpChallenge(challengeToken, otp);
    if (verification.status) {
      return res.status(verification.status).json({ message: verification.message });
    }

    const hashed = await bcrypt.hash(String(newPassword), 10);
    await query('UPDATE users SET password = ? WHERE id = ?', [hashed, verification.user.id]);

    res.status(200).json({
      message: 'Password reset successfully. You can now sign in with your new password.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/auth/resend-admin-otp
router.post('/resend-admin-otp', async (req, res) => {
  try {
    const { challengeToken } = req.body;
    if (!challengeToken) {
      return res.status(400).json({ message: 'Verification token is required' });
    }

    let decoded;
    try {
      decoded = verifyOtpChallengeToken(challengeToken);
    } catch {
      return res.status(401).json({ message: 'Verification session expired. Please request a new OTP.' });
    }

    const users = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [decoded.userId]);
    const user = users[0];
    if (!user || !user.is_active || user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin account is inactive or unauthorized' });
    }

    const latestRows = await query(
      'SELECT expires_at_ms FROM admin_login_otps WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      [user.id]
    );
    if (latestRows[0]) {
      const issuedAtMs = Number(latestRows[0].expires_at_ms) - OTP_TTL_MS;
      const elapsedMs = Date.now() - issuedAtMs;
      if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        return res.status(429).json({ message: `Please wait ${waitSec}s before requesting a new OTP.` });
      }
    }

    const { envAdminEmail } = getAdminEnvConfig();
    const challenge = await createAndSendAdminOtp(user, envAdminEmail || user.email);
    res.status(200).json(challenge);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const users = await query(
      'SELECT id, name, email, role, employee_id, is_active FROM users WHERE id = ? LIMIT 1',
      [req.user.userId]
    );
    const user = users[0];
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    let employee = null;
    if (user.employee_id) {
      const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [user.employee_id]);
      if (empRows[0]) employee = mapEmployee(empRows[0]);
    }

    res.status(200).json({ user: serializeUser(user, employee) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/auth/change-password
router.put('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        message: 'Current password and a new password (min 6 characters) are required',
      });
    }

    const users = await query('SELECT id, password FROM users WHERE id = ? LIMIT 1', [req.user.userId]);
    const user = users[0];
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password = ? WHERE id = ?', [hashed, user.id]);

    res.status(200).json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/auth/employee-access (Admin only)
router.get('/employee-access', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const employeeUsers = await query(
      "SELECT employee_id, email, is_active, updated_at FROM users WHERE role = 'employee' AND employee_id IS NOT NULL"
    );
    const accessMap = {};
    for (const u of employeeUsers) {
      accessMap[String(u.employee_id)] = {
        email: u.email,
        isActive: Boolean(u.is_active),
        updatedAt: u.updated_at,
      };
    }
    res.status(200).json(accessMap);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/auth/employee-access (Admin only)
router.post('/employee-access', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { employeeId, password, isActive = true } = req.body;
    if (!employeeId) {
      return res.status(400).json({ message: 'Employee ID is required' });
    }

    const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [employeeId]);
    const employee = empRows[0];
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const normalizedEmail = employee.email.toLowerCase();
    const existingUsers = await query('SELECT * FROM users WHERE employee_id = ? LIMIT 1', [
      employee.id,
    ]);
    const existingUser = existingUsers[0];

    if (!existingUser) {
      if (!password || password.length < 6) {
        return res.status(400).json({
          message: 'Password (min 6 characters) is required to enable portal access',
        });
      }

      const byEmail = await query(
        'SELECT id, role, employee_id FROM users WHERE email = ? LIMIT 1',
        [normalizedEmail]
      );
      const hashed = await bcrypt.hash(password, 10);

      if (byEmail.length) {
        const conflict = byEmail[0];
        if (conflict.role === 'admin') {
          return res.status(409).json({
            message: `This email (${normalizedEmail}) belongs to the Admin account. Use a different email for this employee or for DEFAULT_ADMIN_EMAIL.`,
          });
        }

        if (conflict.employee_id && Number(conflict.employee_id) !== Number(employee.id)) {
          const otherEmp = await query('SELECT id FROM employees WHERE id = ? LIMIT 1', [
            conflict.employee_id,
          ]);
          if (otherEmp.length) {
            return res.status(409).json({
              message: 'Another employee already uses this email for portal login',
            });
          }
        }

        // Re-link orphaned employee user account left over from an earlier delete
        await query(
          'UPDATE users SET name = ?, email = ?, password = ?, employee_id = ?, is_active = ? WHERE id = ?',
          [employee.name, normalizedEmail, hashed, employee.id, isActive ? 1 : 0, conflict.id]
        );
      } else {
        await query(
          'INSERT INTO users (name, email, password, role, employee_id, is_active) VALUES (?, ?, ?, ?, ?, ?)',
          [employee.name, normalizedEmail, hashed, 'employee', employee.id, isActive ? 1 : 0]
        );
      }
    } else {
      if (password) {
        if (password.length < 6) {
          return res.status(400).json({ message: 'Password must be at least 6 characters' });
        }
        const hashed = await bcrypt.hash(password, 10);
        await query(
          'UPDATE users SET name = ?, email = ?, password = ?, is_active = ? WHERE id = ?',
          [employee.name, normalizedEmail, hashed, isActive ? 1 : 0, existingUser.id]
        );
      } else {
        await query('UPDATE users SET name = ?, email = ?, is_active = ? WHERE id = ?', [
          employee.name,
          normalizedEmail,
          isActive ? 1 : 0,
          existingUser.id,
        ]);
      }
    }

    res.status(200).json({
      message: 'Employee portal access updated',
      access: {
        employeeId: String(employee.id),
        email: normalizedEmail,
        isActive: Boolean(isActive),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
