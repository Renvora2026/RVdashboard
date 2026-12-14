export const mapEmployee = (row) => {
  if (!row) return null;
  return {
    _id: String(row.id),
    id: row.id,
    employeeCode: row.employee_code || '',
    avatarUrl: row.avatar_url || '',
    name: row.name,
    email: row.email,
    phone: row.phone,
    department: row.department,
    role: row.role,
    employmentType: row.employment_type || 'Full-Time',
    salary: Number(row.salary),
    joiningDate: row.joining_date,
    dateOfBirth: row.date_of_birth || null,
    address: row.address,
    emergencyContact: {
      name: row.emergency_contact_name || '',
      relationship: row.emergency_contact_relationship || '',
      phone: row.emergency_contact_phone || '',
    },
    status: row.status,
    performanceRating: Number(row.performance_rating ?? 3),
    workFromHome: Boolean(row.work_from_home),
    projectsCompleted: Number(row.projects_completed ?? 0),
    attendancePercentage: Number(row.attendance_percentage ?? 100),
    promotionEligible: Boolean(row.promotion_eligible),
    promotionScore: Number(row.promotion_score ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

export const mapAttendance = (row) => ({
  _id: String(row.id),
  id: row.id,
  employeeId: row.emp_name
    ? {
        _id: String(row.employee_id),
        name: row.emp_name,
        email: row.emp_email,
        department: row.emp_department,
      }
    : String(row.employee_id),
  date: row.date,
  status: row.status,
  workMode: row.work_mode || 'Office',
  checkInTime: row.check_in_time || '',
  checkOutTime: row.check_out_time || '',
  remarks: row.remarks || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapLeave = (row) => ({
  _id: String(row.id),
  id: row.id,
  employeeId: row.emp_name
    ? {
        _id: String(row.employee_id),
        name: row.emp_name,
        email: row.emp_email,
        department: row.emp_department,
      }
    : String(row.employee_id),
  fromDate: row.from_date,
  toDate: row.to_date,
  reason: row.reason,
  leaveType: row.leave_type,
  status: row.status,
  approvedBy: row.approver_name
    ? {
        _id: String(row.approved_by),
        name: row.approver_name,
        email: row.approver_email,
      }
    : row.approved_by
    ? String(row.approved_by)
    : null,
  remarks: row.remarks || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapTask = (row) => ({
  _id: String(row.id),
  id: row.id,
  title: row.title,
  description: row.description || '',
  assignedTo: row.assignee_name
    ? {
        _id: String(row.assigned_to),
        name: row.assignee_name,
        email: row.assignee_email,
        department: row.assignee_department,
        role: row.assignee_role,
      }
    : String(row.assigned_to),
  assignedBy: row.assigner_name
    ? {
        _id: String(row.assigned_by),
        name: row.assigner_name,
        email: row.assigner_email,
      }
    : null,
  status: row.status,
  priority: row.priority,
  dueDate: row.due_date || null,
  completedAt: row.completed_at || null,
  estimatedHours: Number(row.estimated_hours ?? 0),
  loggedHours: Number(row.logged_hours ?? 0),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const mapSetting = (row) => ({
  _id: String(row.id),
  notificationsEnabled: Boolean(row.notifications_enabled),
  emailAlerts: Boolean(row.email_alerts),
  twoFactorAuth: Boolean(row.two_factor_auth),
  darkMode: Boolean(row.dark_mode),
  accountName: row.account_name,
  accountEmail: row.account_email,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});
