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
        employeeCode: row.emp_code || '',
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
        employeeCode: row.emp_code || '',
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

export const mapTask = (row) => {
  let assignedTo = null;
  if (row.assigned_to && row.assignee_name) {
    assignedTo = {
      _id: String(row.assigned_to),
      assigneeKey: `emp:${row.assigned_to}`,
      employeeId: String(row.assigned_to),
      userId: row.assigned_to_user_id
        ? String(row.assigned_to_user_id)
        : row.emp_user_id
        ? String(row.emp_user_id)
        : null,
      employeeCode: row.assignee_code || '',
      avatarUrl: row.assignee_avatar || '',
      name: row.assignee_name,
      email: row.assignee_email,
      department: row.assignee_department,
      role: row.assignee_role,
      isAdmin: false,
    };
  } else if (row.assigned_to_user_id && row.user_assignee_name) {
    assignedTo = {
      _id: String(row.assigned_to_user_id),
      assigneeKey: `user:${row.assigned_to_user_id}`,
      employeeId: null,
      userId: String(row.assigned_to_user_id),
      employeeCode: '',
      avatarUrl: row.user_assignee_avatar || '',
      name: row.user_assignee_name,
      email: row.user_assignee_email,
      department: 'Administration',
      role: 'Admin',
      isAdmin: true,
    };
  } else if (row.assigned_to) {
    assignedTo = String(row.assigned_to);
  }

  return {
    _id: String(row.id),
    id: row.id,
    projectId: row.project_id ? String(row.project_id) : '',
    project: row.project_id
      ? {
          _id: String(row.project_id),
          name: row.project_name || '',
          status: row.project_status || '',
        }
      : null,
    title: row.title,
    description: row.description || '',
    solution: row.solution || '',
    assignedTo,
    assignedBy: row.assigned_by
      ? {
          _id: String(row.assigned_by),
          name: row.assigner_name || '',
          email: row.assigner_email || '',
          role: row.assigner_role || '',
          avatarUrl: row.assigner_avatar || '',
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
  };
};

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
