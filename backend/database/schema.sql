-- Renvora Tech Workplace Portal - MySQL / phpMyAdmin Schema
-- Import this file into your Hostinger MySQL database via phpMyAdmin (Import tab).
-- Note: Select your created Hostinger database in phpMyAdmin first before importing.

CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(50) UNIQUE NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(50) NOT NULL,
  department ENUM('Engineering', 'Sales', 'HR', 'Marketing', 'Operations', 'Finance') NOT NULL,
  role VARCHAR(150) NOT NULL,
  employment_type ENUM('Full-Time', 'Part-Time', 'Contract', 'Intern') NOT NULL DEFAULT 'Full-Time',
  salary DECIMAL(12, 2) NOT NULL,
  joining_date DATE NOT NULL,
  date_of_birth DATE NULL,
  address TEXT NOT NULL,
  emergency_contact_name VARCHAR(150) DEFAULT '',
  emergency_contact_relationship VARCHAR(100) DEFAULT '',
  emergency_contact_phone VARCHAR(50) DEFAULT '',
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  performance_rating DECIMAL(3, 2) NOT NULL DEFAULT 3.00,
  work_from_home TINYINT(1) NOT NULL DEFAULT 0,
  projects_completed INT NOT NULL DEFAULT 0,
  attendance_percentage DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
  promotion_eligible TINYINT(1) NOT NULL DEFAULT 0,
  promotion_score INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'employee') NOT NULL DEFAULT 'employee',
  employee_id INT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  forgot_password_count INT NOT NULL DEFAULT 0,
  avatar_url VARCHAR(500) NOT NULL DEFAULT '',
  avatar_public_id VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  date DATE NOT NULL,
  status ENUM('Present', 'Absent', 'Leave', 'Half-Day') NOT NULL,
  work_mode ENUM('Office', 'WFH') NOT NULL DEFAULT 'Office',
  check_in_time VARCHAR(40) DEFAULT '',
  check_out_time VARCHAR(40) DEFAULT '',
  remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_attendance_emp_date (employee_id, date),
  CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS leaves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  reason TEXT NOT NULL,
  leave_type ENUM('Casual', 'Sick', 'Earned', 'Unpaid') NOT NULL DEFAULT 'Casual',
  status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  approved_by INT NULL,
  remarks TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_leaves_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_leaves_approver FOREIGN KEY (approved_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  solution TEXT NULL,
  assigned_to INT NULL,
  assigned_to_user_id INT NULL,
  assigned_by INT NULL,
  status ENUM('Todo', 'In Progress', 'Review', 'Done') NOT NULL DEFAULT 'Todo',
  priority ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
  due_date DATE NULL,
  completed_at DATETIME NULL,
  estimated_hours DECIMAL(6, 2) NOT NULL DEFAULT 0,
  logged_hours DECIMAL(6, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tasks_project (project_id),
  CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_to) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_tasks_assignee_user FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_tasks_assigner FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS projects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  client_name VARCHAR(150) DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NULL,
  costing DECIMAL(12, 2) NOT NULL DEFAULT 0,
  status ENUM('Planned', 'In Progress', 'On Hold', 'Completed') NOT NULL DEFAULT 'Planned',
  lead_employee_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_projects_lead FOREIGN KEY (lead_employee_id) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  employee_id INT NOT NULL,
  role_in_project VARCHAR(100) NOT NULL DEFAULT 'Member',
  is_lead TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_project_member (project_id, employee_id),
  CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS monthly_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  payment_month VARCHAR(7) NOT NULL,
  base_salary DECIMAL(12, 2) NOT NULL DEFAULT 0,
  bonus DECIMAL(12, 2) NOT NULL DEFAULT 0,
  deductions DECIMAL(12, 2) NOT NULL DEFAULT 0,
  net_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  status ENUM('Pending', 'Paid') NOT NULL DEFAULT 'Pending',
  payment_date DATE NULL,
  payment_method ENUM('Bank Transfer', 'UPI', 'Cash', 'Cheque') NOT NULL DEFAULT 'Bank Transfer',
  transaction_ref VARCHAR(150) DEFAULT '',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_payment_emp_month (employee_id, payment_month),
  CONSTRAINT fk_payments_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  notifications_enabled TINYINT(1) NOT NULL DEFAULT 1,
  email_alerts TINYINT(1) NOT NULL DEFAULT 1,
  two_factor_auth TINYINT(1) NOT NULL DEFAULT 0,
  dark_mode TINYINT(1) NOT NULL DEFAULT 0,
  account_name VARCHAR(150) NOT NULL DEFAULT 'Admin User',
  account_email VARCHAR(191) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('direct', 'group') NOT NULL DEFAULT 'direct',
  name VARCHAR(150) DEFAULT '',
  description TEXT NULL,
  direct_key VARCHAR(100) NULL UNIQUE,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_conv_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversation_participants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  user_id INT NOT NULL,
  is_admin TINYINT(1) NOT NULL DEFAULT 0,
  last_read_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_conv_user (conversation_id, user_id),
  CONSTRAINT fk_cp_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_cp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  sender_id INT NOT NULL,
  body TEXT NOT NULL,
  attachment_name VARCHAR(255) DEFAULT '',
  attachment_path VARCHAR(500) DEFAULT '',
  attachment_mime VARCHAR(150) DEFAULT '',
  attachment_size INT NOT NULL DEFAULT 0,
  edited_at DATETIME NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  deleted_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_messages_conv_created (conversation_id, created_at),
  CONSTRAINT fk_msg_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_deleted_by FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  user_id INT NOT NULL,
  delivered_at DATETIME NULL,
  seen_at DATETIME NULL,
  UNIQUE KEY uniq_msg_receipt (message_id, user_id),
  CONSTRAINT fk_mr_message FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_mr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_login_otps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  otp_hash VARCHAR(64) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  expires_at_ms BIGINT NOT NULL,
  verified_at_ms BIGINT NULL,
  used_at_ms BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_admin_otp_user (user_id, expires_at_ms),
  CONSTRAINT fk_admin_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  dedupe_key VARCHAR(120) NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('Leave', 'Attendance', 'Task', 'Project', 'Payment', 'System', 'Chat') NOT NULL DEFAULT 'System',
  link VARCHAR(255) NOT NULL DEFAULT '',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  read_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_notif_user_dedupe (user_id, dedupe_key),
  INDEX idx_notif_user_created (user_id, created_at),
  INDEX idx_notif_user_read (user_id, is_read),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  category ENUM('Rent', 'Software', 'Hosting', 'Marketing', 'Equipment', 'Travel', 'Other') NOT NULL DEFAULT 'Other',
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  expense_date DATE NOT NULL,
  paid_date DATE NULL,
  status ENUM('Paid', 'Pending') NOT NULL DEFAULT 'Pending',
  payment_method ENUM('Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card') NOT NULL DEFAULT 'Bank Transfer',
  notes TEXT,
  receipt_name VARCHAR(255) DEFAULT '',
  receipt_path VARCHAR(500) DEFAULT '',
  receipt_mime VARCHAR(150) DEFAULT '',
  receipt_size INT NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_expenses_date (expense_date),
  INDEX idx_expenses_paid_date (paid_date),
  INDEX idx_expenses_status (status),
  INDEX idx_expenses_category (category),
  CONSTRAINT fk_expenses_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_milestones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  due_date DATE NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_advance TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pmilestone_project (project_id),
  INDEX idx_pmilestone_due (due_date),
  CONSTRAINT fk_pmilestone_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(50) NOT NULL UNIQUE,
  project_id INT NOT NULL,
  milestone_id INT NOT NULL,
  amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_date DATE NOT NULL,
  payment_method ENUM('Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card') NOT NULL DEFAULT 'Bank Transfer',
  transaction_ref VARCHAR(150) DEFAULT '',
  notes TEXT,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ppay_project (project_id),
  INDEX idx_ppay_milestone (milestone_id),
  INDEX idx_ppay_date (payment_date),
  CONSTRAINT fk_ppay_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_ppay_milestone FOREIGN KEY (milestone_id) REFERENCES project_milestones(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ppay_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
