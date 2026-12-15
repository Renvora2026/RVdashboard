export default {
  version: '006_project_tasks_and_any_assignee',
  name: 'Link tasks to projects and allow assigning tasks to any user (admin or employee)',
  up: async (conn, { addColumnIfMissing, addIndexIfMissing, addConstraintIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'tasks',
      'project_id',
      'ALTER TABLE tasks ADD COLUMN project_id INT NULL AFTER id'
    );
    await addColumnIfMissing(
      conn,
      'tasks',
      'assigned_to_user_id',
      'ALTER TABLE tasks ADD COLUMN assigned_to_user_id INT NULL AFTER assigned_to'
    );

    await conn.query('ALTER TABLE tasks MODIFY COLUMN assigned_to INT NULL');

    await addIndexIfMissing(
      conn,
      'tasks',
      'idx_tasks_project',
      'ALTER TABLE tasks ADD INDEX idx_tasks_project (project_id)'
    );

    await addConstraintIfMissing(
      conn,
      'tasks',
      'fk_tasks_project',
      'ALTER TABLE tasks ADD CONSTRAINT fk_tasks_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL'
    );

    await addConstraintIfMissing(
      conn,
      'tasks',
      'fk_tasks_assignee_user',
      'ALTER TABLE tasks ADD CONSTRAINT fk_tasks_assignee_user FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE SET NULL'
    );
  },
};
