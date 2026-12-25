export default {
  version: '010_finance_tables',
  name: 'Add expenses, project_milestones, and project_payments tables (additive, preserves existing data)',
  up: async (conn) => {
    await conn.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  },
};
