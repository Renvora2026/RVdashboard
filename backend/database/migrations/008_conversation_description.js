export default {
  version: '008_conversation_description',
  name: 'Add description column to conversations for editable group descriptions',
  up: async (conn, { addColumnIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'conversations',
      'description',
      'ALTER TABLE conversations ADD COLUMN description TEXT NULL AFTER name'
    );
  },
};
