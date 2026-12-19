import express from 'express';
import bcrypt from 'bcryptjs';
import { getPool, query } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { mapEmployee } from '../utils/serializers.js';
import { sortByEmployeeCode } from '../utils/sorting.js';
import { deleteAvatarFile } from '../utils/avatarStorage.js';

const router = express.Router();

const VALID_EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Intern'];
const VALID_DEPARTMENTS = ['Engineering', 'Sales', 'HR', 'Marketing', 'Operations', 'Finance'];

const isValidSalary = (salary) => {
  if (salary === undefined || salary === null || salary === '') return false;
  const numericSalary = Number(salary);
  return Number.isFinite(numericSalary) && numericSalary >= 0;
};

const normalizeEmploymentType = (value, roleHint = '') => {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) {
    return String(roleHint || '').toLowerCase().includes('intern') ? 'Intern' : 'Full-Time';
  }
  if (raw === 'employee' || raw === 'full time' || raw === 'full-time' || raw === 'fulltime') {
    return 'Full-Time';
  }
  if (raw === 'part time' || raw === 'part-time' || raw === 'parttime') {
    return 'Part-Time';
  }
  if (raw === 'contract' || raw === 'contractor') {
    return 'Contract';
  }
  if (raw === 'intern' || raw === 'internship') {
    return 'Intern';
  }
  return String(value).trim();
};

const normalizeDepartment = (value) => {
  const raw = String(value || '').trim().toLowerCase();
  const match = VALID_DEPARTMENTS.find((dept) => dept.toLowerCase() === raw);
  return match || String(value || '').trim();
};

const getEmployeeTypeChar = (employmentType = 'Full-Time') =>
  String(employmentType || '').trim().toLowerCase() === 'intern' ? 'I' : 'E';

const getMaxEmployeeSequence = async (execQuery, typeChar) => {
  const prefix = `RVT00${typeChar}`;
  const rows = await execQuery(
    'SELECT employee_code FROM employees WHERE employee_code LIKE ? OR employee_code LIKE ?',
    [`${prefix}%`, `RVT - 00${typeChar}%`]
  );

  const codePattern = new RegExp(`^RVT(?:\\s*-\\s*)?00${typeChar}(\\d+)$`, 'i');
  let maxSeq = 0;
  for (const row of rows) {
    const match = String(row.employee_code || '').trim().match(codePattern);
    if (match) {
      const num = Number(match[1]);
      if (num > maxSeq) maxSeq = num;
    }
  }
  return maxSeq;
};

const generateEmployeeCode = async (employmentType = 'Full-Time', execQuery = query) => {
  const typeChar = getEmployeeTypeChar(employmentType);
  const maxSeq = await getMaxEmployeeSequence(execQuery, typeChar);
  return `RVT00${typeChar}${maxSeq + 1}`;
};

const linkPortalUserAccount = async (
  execQuery,
  { employeeId, name, email, portalPassword, isActive = true }
) => {
  if (!portalPassword) return;
  const activeFlag = isActive ? 1 : 0;
  const hashed = await bcrypt.hash(portalPassword, 10);

  const byEmployee = await execQuery(
    "SELECT id FROM users WHERE employee_id = ? AND role = 'employee' LIMIT 1",
    [employeeId]
  );
  if (byEmployee.length) {
    await execQuery(
      'UPDATE users SET name = ?, email = ?, password = ?, is_active = ? WHERE id = ?',
      [name, email, hashed, activeFlag, byEmployee[0].id]
    );
    return;
  }

  const existingUsers = await execQuery(
    'SELECT id, role, employee_id FROM users WHERE email = ? LIMIT 1',
    [email]
  );
  if (!existingUsers.length) {
    await execQuery(
      'INSERT INTO users (name, email, password, role, employee_id, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [name, email, hashed, 'employee', employeeId, activeFlag]
    );
  } else if (existingUsers[0].role === 'employee') {
    const linkedEmp = existingUsers[0].employee_id
      ? await execQuery('SELECT id FROM employees WHERE id = ? LIMIT 1', [existingUsers[0].employee_id])
      : [];
    if (!linkedEmp.length) {
      await execQuery(
        'UPDATE users SET name = ?, email = ?, password = ?, employee_id = ?, is_active = ? WHERE id = ?',
        [name, email, hashed, employeeId, activeFlag, existingUsers[0].id]
      );
    }
  }
};

// GET all employees
router.get('/', authenticate, async (req, res) => {
  try {
    const { status } = req.query;
    let whereClause = "WHERE status = 'active'";
    if (req.user.role === 'admin') {
      if (status === 'all') whereClause = '';
      else if (status === 'inactive') whereClause = "WHERE status = 'inactive'";
    }

    if (req.user.role === 'employee') {
      const rows = await query(
        `SELECT e.id, e.employee_code, e.name, e.email, e.department, e.role, e.employment_type, e.work_from_home, e.status,
                u.avatar_url
         FROM employees e
         LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
         ${whereClause ? whereClause.replace(/\bstatus\b/g, 'e.status') : ''}
         ORDER BY e.name ASC`
      );
      return res.status(200).json(
        sortByEmployeeCode(
          rows.map((r) => ({
            _id: String(r.id),
            employeeCode: r.employee_code || '',
            avatarUrl: r.avatar_url || '',
            name: r.name,
            email: r.email,
            department: r.department,
            role: r.role,
            employmentType: r.employment_type,
            workFromHome: Boolean(r.work_from_home),
            status: r.status,
          }))
        )
      );
    }

    const adminWhere = whereClause ? whereClause.replace(/\bstatus\b/g, 'e.status') : '';
    const rows = await query(
      `SELECT e.*, u.avatar_url
       FROM employees e
       LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
       ${adminWhere}`
    );
    res.status(200).json(sortByEmployeeCode(rows.map(mapEmployee)));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET own employee profile
router.get('/me', authenticate, async (req, res) => {
  try {
    if (!req.user.employeeId) {
      return res.status(404).json({ message: 'No employee profile linked to this account' });
    }
    const rows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [req.user.employeeId]);
    if (!rows[0]) {
      return res.status(404).json({ message: 'Employee profile not found' });
    }
    res.status(200).json(mapEmployee(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT update own editable personal details
router.put('/me', authenticate, async (req, res) => {
  try {
    if (!req.user.employeeId) {
      return res.status(404).json({ message: 'No employee profile linked to this account' });
    }
    const existing = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [req.user.employeeId]);
    if (!existing[0]) {
      return res.status(404).json({ message: 'Employee profile not found' });
    }

    const current = existing[0];
    const { phone, address, dateOfBirth, emergencyContact } = req.body;

    await query(
      `UPDATE employees
       SET phone = ?, address = ?, date_of_birth = ?,
           emergency_contact_name = ?, emergency_contact_relationship = ?, emergency_contact_phone = ?
       WHERE id = ?`,
      [
        phone !== undefined ? String(phone).trim() : current.phone,
        address !== undefined ? String(address).trim() : current.address,
        dateOfBirth !== undefined ? dateOfBirth || null : current.date_of_birth,
        emergencyContact?.name !== undefined
          ? emergencyContact.name.trim()
          : current.emergency_contact_name,
        emergencyContact?.relationship !== undefined
          ? emergencyContact.relationship.trim()
          : current.emergency_contact_relationship,
        emergencyContact?.phone !== undefined
          ? emergencyContact.phone.trim()
          : current.emergency_contact_phone,
        current.id,
      ]
    );

    const updated = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [current.id]);
    res.status(200).json(mapEmployee(updated[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET count of employees by department
router.get('/stats/department', authenticate, async (req, res) => {
  try {
    const stats = await query(
      "SELECT department AS _id, COUNT(*) AS count FROM employees WHERE status = 'active' GROUP BY department"
    );
    res.status(200).json(stats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST bulk import employees from Excel (Admin only)
router.post('/bulk', authenticate, requireRole('admin'), async (req, res) => {
  const rowsInput = req.body?.employees;
  if (!Array.isArray(rowsInput) || rowsInput.length === 0) {
    return res.status(400).json({ message: 'Please provide at least one employee row to import.' });
  }
  if (rowsInput.length > 500) {
    return res.status(400).json({ message: 'Bulk upload supports up to 500 rows per batch.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seenEmails = new Set();
  const seenCodes = new Set();
  const validationErrors = [];
  const preparedRows = [];

  for (let idx = 0; idx < rowsInput.length; idx += 1) {
    const row = rowsInput[idx] || {};
    const rowNum = idx + 1;
    const name = String(row.name || '').trim();
    const email = String(row.email || '').trim().toLowerCase();
    const phone = String(row.phone || '').trim();
    const role = String(row.role || '').trim();
    const employmentType = normalizeEmploymentType(row.employmentType, role);
    const department = normalizeDepartment(row.department);
    const salary = row.salary === '' || row.salary === undefined || row.salary === null ? 0 : row.salary;
    const joiningDate = row.joiningDate ? String(row.joiningDate).trim().split('T')[0] : '';
    const dateOfBirth = row.dateOfBirth ? String(row.dateOfBirth).trim().split('T')[0] : null;
    const address = String(row.address || '').trim();
    const employeeCode = String(row.employeeCode || '').trim().toUpperCase();
    const portalPassword = row.portalPassword ? String(row.portalPassword) : '';

    const rowIssues = [];
    if (!name) rowIssues.push('Name is required');
    if (!email || !emailRegex.test(email)) rowIssues.push('Valid email is required');
    if (!phone) rowIssues.push('Phone is required');
    if (!VALID_DEPARTMENTS.includes(department)) {
      rowIssues.push(`Department must be one of: ${VALID_DEPARTMENTS.join(', ')}`);
    }
    if (!role) rowIssues.push('Role is required');
    if (!VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
      rowIssues.push(`Employment Type must be one of: ${VALID_EMPLOYMENT_TYPES.join(', ')}`);
    }
    if (!isValidSalary(salary)) rowIssues.push('Salary must be 0 or greater');
    if (!joiningDate || Number.isNaN(new Date(joiningDate).getTime())) {
      rowIssues.push('Valid Joining Date (YYYY-MM-DD) is required');
    }
    if (dateOfBirth && Number.isNaN(new Date(dateOfBirth).getTime())) {
      rowIssues.push('Date of Birth must be a valid date (YYYY-MM-DD)');
    }
    if (!address) rowIssues.push('Address is required');
    if (portalPassword && portalPassword.length < 6) {
      rowIssues.push('Portal password must be at least 6 characters');
    }

    if (email) {
      if (seenEmails.has(email)) rowIssues.push('Duplicate email in uploaded file');
      seenEmails.add(email);
    }
    if (employeeCode) {
      if (seenCodes.has(employeeCode)) rowIssues.push('Duplicate Employee ID in uploaded file');
      seenCodes.add(employeeCode);
    }

    if (rowIssues.length) {
      validationErrors.push(`Row ${rowNum}${name ? ` (${name})` : ''}: ${rowIssues.join('; ')}`);
      continue;
    }

    preparedRows.push({
      rowNum,
      employeeCode,
      name,
      email,
      phone,
      department,
      role,
      employmentType,
      salary: Number(salary),
      joiningDate,
      dateOfBirth,
      address,
      emergencyContact: {
        name: String(row.emergencyContact?.name || row.emergencyContactName || '').trim(),
        relationship: String(row.emergencyContact?.relationship || row.emergencyContactRelationship || '').trim(),
        phone: String(row.emergencyContact?.phone || row.emergencyContactPhone || '').trim(),
      },
      workFromHome:
        row.workFromHome === true ||
        row.workFromHome === 1 ||
        ['true', 'yes', '1', 'wfh'].includes(String(row.workFromHome || '').trim().toLowerCase()),
      portalPassword,
    });
  }

  if (validationErrors.length) {
    return res.status(400).json({
      message: validationErrors.slice(0, 5).join(' | '),
      errors: validationErrors,
    });
  }

  let conn;
  try {
    conn = await getPool().getConnection();
    await conn.beginTransaction();
    const txQuery = async (sql, params = []) => {
      const [rows] = await conn.query(sql, params);
      return rows;
    };

    const existingEmails = await txQuery('SELECT email, employee_code FROM employees');
    const existingEmailSet = new Set(existingEmails.map((r) => String(r.email || '').toLowerCase()));
    const existingCodeSet = new Set(existingEmails.map((r) => String(r.employee_code || '').toUpperCase()));

    const conflictErrors = [];
    for (const item of preparedRows) {
      if (existingEmailSet.has(item.email)) {
        conflictErrors.push(`Row ${item.rowNum} (${item.email}): Employee email already exists`);
      }
      if (item.employeeCode && existingCodeSet.has(item.employeeCode)) {
        conflictErrors.push(`Row ${item.rowNum} (${item.employeeCode}): Employee ID already exists`);
      }
    }

    if (conflictErrors.length) {
      await conn.rollback();
      return res.status(409).json({
        message: conflictErrors.slice(0, 5).join(' | '),
        errors: conflictErrors,
      });
    }

    const seqByType = {
      E: await getMaxEmployeeSequence(txQuery, 'E'),
      I: await getMaxEmployeeSequence(txQuery, 'I'),
    };
    const usedCodes = new Set(existingCodeSet);
    for (const item of preparedRows) {
      if (item.employeeCode) usedCodes.add(item.employeeCode);
    }

    const insertedIds = [];
    for (const item of preparedRows) {
      let code = item.employeeCode;
      if (!code) {
        const typeChar = getEmployeeTypeChar(item.employmentType);
        do {
          seqByType[typeChar] += 1;
          code = `RVT00${typeChar}${seqByType[typeChar]}`;
        } while (usedCodes.has(code));
        usedCodes.add(code);
      }

      const result = await txQuery(
        `INSERT INTO employees
         (employee_code, name, email, phone, department, role, employment_type, salary,
          joining_date, date_of_birth, address,
          emergency_contact_name, emergency_contact_relationship, emergency_contact_phone, work_from_home)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          item.name,
          item.email,
          item.phone,
          item.department,
          item.role,
          item.employmentType,
          item.salary,
          item.joiningDate,
          item.dateOfBirth,
          item.address,
          item.emergencyContact.name,
          item.emergencyContact.relationship,
          item.emergencyContact.phone,
          item.workFromHome ? 1 : 0,
        ]
      );

      const newEmployeeId = result.insertId;
      insertedIds.push(newEmployeeId);

      await linkPortalUserAccount(txQuery, {
        employeeId: newEmployeeId,
        name: item.name,
        email: item.email,
        portalPassword: item.portalPassword,
      });
    }

    await conn.commit();

    const placeholders = insertedIds.map(() => '?').join(', ');
    const createdRows = await query(
      `SELECT * FROM employees WHERE id IN (${placeholders}) ORDER BY id DESC`,
      insertedIds
    );
    res.status(201).json({
      importedCount: createdRows.length,
      employees: sortByEmployeeCode(createdRows.map(mapEmployee)),
    });
  } catch (error) {
    if (conn) await conn.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Duplicate employee email or code found during import' });
    }
    res.status(500).json({ message: error.message });
  } finally {
    if (conn) conn.release();
  }
});

// POST create new employee (Admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      employeeCode,
      name,
      email,
      phone,
      department,
      role,
      employmentType,
      salary,
      joiningDate,
      dateOfBirth,
      address,
      emergencyContact,
      workFromHome,
      portalPassword,
    } = req.body;

    if (!name || !email || !phone || !department || !role || !employmentType || !isValidSalary(salary) || !joiningDate || !address) {
      return res.status(400).json({ message: 'All required employee fields (including Employment Type) must be provided' });
    }
    if (!VALID_EMPLOYMENT_TYPES.includes(employmentType)) {
      return res.status(400).json({ message: 'Invalid employment type' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await query('SELECT id FROM employees WHERE email = ? LIMIT 1', [normalizedEmail]);
    if (existing.length) {
      return res.status(409).json({ message: 'Employee with this email already exists' });
    }

    if (portalPassword && portalPassword.length < 6) {
      return res.status(400).json({ message: 'Portal password must be at least 6 characters' });
    }

    const resolvedType = employmentType || 'Full-Time';
    const code = employeeCode?.trim() || (await generateEmployeeCode(resolvedType));

    const result = await query(
      `INSERT INTO employees
       (employee_code, name, email, phone, department, role, employment_type, salary,
        joining_date, date_of_birth, address,
        emergency_contact_name, emergency_contact_relationship, emergency_contact_phone, work_from_home)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        name.trim(),
        normalizedEmail,
        phone.trim(),
        department,
        role.trim(),
        employmentType || 'Full-Time',
        Number(salary),
        String(joiningDate).split('T')[0],
        dateOfBirth ? String(dateOfBirth).split('T')[0] : null,
        address.trim(),
        emergencyContact?.name?.trim() || '',
        emergencyContact?.relationship?.trim() || '',
        emergencyContact?.phone?.trim() || '',
        workFromHome ? 1 : 0,
      ]
    );

    const newEmployeeId = result.insertId;

    await linkPortalUserAccount(query, {
      employeeId: newEmployeeId,
      name: name.trim(),
      email: normalizedEmail,
      portalPassword,
    });

    const rows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [newEmployeeId]);
    res.status(201).json(mapEmployee(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Employee email or code already exists' });
    }
    res.status(500).json({ message: error.message });
  }
});

// PUT update employee (Admin only)
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [req.params.id]);
    const current = existing[0];
    if (!current) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const {
      employeeCode,
      name,
      email,
      phone,
      department,
      role,
      employmentType,
      salary,
      joiningDate,
      dateOfBirth,
      address,
      emergencyContact,
      workFromHome,
      status,
      portalPassword,
    } = req.body;

    if (portalPassword && String(portalPassword).length < 6) {
      return res.status(400).json({ message: 'Portal password must be at least 6 characters' });
    }

    const updatedName = name !== undefined ? name.trim() : current.name;
    const updatedEmail = email !== undefined ? email.trim().toLowerCase() : current.email;
    const updatedStatus = status !== undefined ? status : current.status;
    const updatedType = employmentType !== undefined ? employmentType : current.employment_type;
    const updatedCode =
      employeeCode !== undefined
        ? employeeCode.trim() || (await generateEmployeeCode(updatedType))
        : current.employee_code || (await generateEmployeeCode(updatedType));

    await query(
      `UPDATE employees
       SET employee_code = ?, name = ?, email = ?, phone = ?, department = ?, role = ?,
           employment_type = ?, salary = ?, joining_date = ?, date_of_birth = ?, address = ?,
           emergency_contact_name = ?, emergency_contact_relationship = ?, emergency_contact_phone = ?,
           work_from_home = ?, status = ?
       WHERE id = ?`,
      [
        updatedCode,
        updatedName,
        updatedEmail,
        phone !== undefined ? phone.trim() : current.phone,
        department !== undefined ? department : current.department,
        role !== undefined ? role.trim() : current.role,
        updatedType,
        salary !== undefined ? Number(salary) : current.salary,
        joiningDate !== undefined ? String(joiningDate).split('T')[0] : current.joining_date,
        dateOfBirth !== undefined
          ? dateOfBirth
            ? String(dateOfBirth).split('T')[0]
            : null
          : current.date_of_birth,
        address !== undefined ? address.trim() : current.address,
        emergencyContact?.name !== undefined
          ? emergencyContact.name.trim()
          : current.emergency_contact_name,
        emergencyContact?.relationship !== undefined
          ? emergencyContact.relationship.trim()
          : current.emergency_contact_relationship,
        emergencyContact?.phone !== undefined
          ? emergencyContact.phone.trim()
          : current.emergency_contact_phone,
        workFromHome !== undefined ? (workFromHome ? 1 : 0) : current.work_from_home,
        updatedStatus,
        current.id,
      ]
    );

    if (portalPassword) {
      await linkPortalUserAccount(query, {
        employeeId: current.id,
        name: updatedName,
        email: updatedEmail,
        portalPassword: String(portalPassword),
        isActive: updatedStatus === 'active',
      });
    } else {
      await query('UPDATE users SET name = ?, email = ?, is_active = ? WHERE employee_id = ?', [
        updatedName,
        updatedEmail,
        updatedStatus === 'active' ? 1 : 0,
        current.id,
      ]);
    }

    const rows = await query('SELECT * FROM employees WHERE id = ? LIMIT 1', [current.id]);
    res.status(200).json(mapEmployee(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE employee permanently from database (Admin only)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.execute('SELECT * FROM employees WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (!existing.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Employee not found' });
    }

    const deletedEmployee = mapEmployee(existing[0]);

    const [linkedUsers] = await conn.execute(
      "SELECT avatar_url, avatar_public_id FROM users WHERE employee_id = ? AND role = 'employee'",
      [req.params.id]
    );

    await conn.execute("DELETE FROM users WHERE employee_id = ? AND role = 'employee'", [
      req.params.id,
    ]);
    await conn.execute('DELETE FROM employees WHERE id = ?', [req.params.id]);

    await conn.commit();

    for (const u of linkedUsers) {
      deleteAvatarFile(u.avatar_public_id || u.avatar_url);
    }
    res.status(200).json({
      message: 'Employee deleted permanently from database',
      employee: deletedEmployee,
    });
  } catch (error) {
    await conn.rollback().catch(() => {});
    res.status(500).json({ message: error.message });
  } finally {
    conn.release();
  }
});

// GET single employee by ID
router.get('/:id', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'employee' && req.user.employeeId !== req.params.id) {
      return res.status(403).json({ message: 'Forbidden: you can only view your own details' });
    }

    const rows = await query(
      `SELECT e.*, u.avatar_url
       FROM employees e
       LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
       WHERE e.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) {
      return res.status(404).json({ message: 'Employee not found' });
    }
    res.status(200).json(mapEmployee(rows[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
