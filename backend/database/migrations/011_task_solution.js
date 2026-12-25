export default {
  version: '011_task_solution',
  name: 'Add solution column to tasks for mandatory completion summary',
  up: async (conn, { addColumnIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'tasks',
      'solution',
      'ALTER TABLE tasks ADD COLUMN solution TEXT NULL AFTER description'
    );
  },
};
