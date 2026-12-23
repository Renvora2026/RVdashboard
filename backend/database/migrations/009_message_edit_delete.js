export default {
  version: '009_message_edit_delete',
  name: 'Add edited_at, is_deleted, deleted_at, and deleted_by columns to messages',
  up: async (conn, { addColumnIfMissing, addConstraintIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'messages',
      'edited_at',
      'ALTER TABLE messages ADD COLUMN edited_at DATETIME NULL AFTER attachment_size'
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'is_deleted',
      'ALTER TABLE messages ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER edited_at'
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'deleted_at',
      'ALTER TABLE messages ADD COLUMN deleted_at DATETIME NULL AFTER is_deleted'
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'deleted_by',
      'ALTER TABLE messages ADD COLUMN deleted_by INT NULL AFTER deleted_at'
    );
    await addConstraintIfMissing(
      conn,
      'messages',
      'fk_msg_deleted_by',
      'ALTER TABLE messages ADD CONSTRAINT fk_msg_deleted_by FOREIGN KEY (deleted_by) REFERENCES users(id) ON DELETE SET NULL'
    );
  },
};
