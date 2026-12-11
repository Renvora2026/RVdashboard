import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { authenticate, requireRole, signToken } from '../middleware/auth.js';
import { mapEmployee } from '../utils/serializers.js';

const router = express.Router();

const serializeUser = (user, employee = null) => ({
  id: String(user.id),
  name: user.name,
  email: user.email,
  role: user.role,
  employeeId: user.employee_id ? String(user.employee_id) : null,
  employee,
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const users = await query('SELECT * FROM users WHERE email = ? LIMIT 1', [normalizedEmail]);
    const user = users[0];

    if (!user || !user.is_active) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    let employee = null;
    if (user.employee_id) {
      const empRows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [user.employee_id]);
      if (empRows[0]) {
        if (empRows[0].status === 'inactive') {
          return res.status(403).json({ message: 'Employee account is inactive. Contact HR/Admin.' });
        }
        employee = mapEmployee(empRows[0]);
      }
    }

    const token = signToken(user);
    res.status(200).json({
      token,
      user: serializeUser(user, employee),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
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

      const byEmail = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [normalizedEmail]);
      if (byEmail.length) {
        return res.status(409).json({ message: 'A user account with this email already exists' });
      }

      const hashed = await bcrypt.hash(password, 10);
      await query(
        'INSERT INTO users (name, email, password, role, employee_id, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        [employee.name, normalizedEmail, hashed, 'employee', employee.id, isActive ? 1 : 0]
      );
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
