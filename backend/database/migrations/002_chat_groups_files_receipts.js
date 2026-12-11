export default {
  version: '002_chat_groups_files_receipts',
  name: 'Ensure chat groups, file attachment columns, and message receipts exist',
  up: async (conn, { addColumnIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'conversations',
      'type',
      "ALTER TABLE conversations ADD COLUMN type ENUM('direct', 'group') NOT NULL DEFAULT 'direct' AFTER id"
    );
    await addColumnIfMissing(
      conn,
      'conversations',
      'name',
      "ALTER TABLE conversations ADD COLUMN name VARCHAR(150) DEFAULT '' AFTER type"
    );
    await addColumnIfMissing(
      conn,
      'conversations',
      'created_by',
      'ALTER TABLE conversations ADD COLUMN created_by INT NULL AFTER direct_key'
    );
    await conn.query('ALTER TABLE conversations MODIFY COLUMN direct_key VARCHAR(100) NULL');

    await addColumnIfMissing(
      conn,
      'conversation_participants',
      'is_admin',
      'ALTER TABLE conversation_participants ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER user_id'
    );

    await addColumnIfMissing(
      conn,
      'messages',
      'attachment_name',
      "ALTER TABLE messages ADD COLUMN attachment_name VARCHAR(255) DEFAULT '' AFTER body"
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'attachment_path',
      "ALTER TABLE messages ADD COLUMN attachment_path VARCHAR(500) DEFAULT '' AFTER attachment_name"
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'attachment_mime',
      "ALTER TABLE messages ADD COLUMN attachment_mime VARCHAR(150) DEFAULT '' AFTER attachment_path"
    );
    await addColumnIfMissing(
      conn,
      'messages',
      'attachment_size',
      'ALTER TABLE messages ADD COLUMN attachment_size INT NOT NULL DEFAULT 0 AFTER attachment_mime'
    );
  },
};
