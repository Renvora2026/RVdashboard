export default {
  version: '005_user_profile_picture',
  name: 'Add avatar_url and avatar_public_id columns to users table',
  up: async (conn, { addColumnIfMissing }) => {
    await addColumnIfMissing(
      conn,
      'users',
      'avatar_url',
      "ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) NOT NULL DEFAULT '' AFTER forgot_password_count"
    );

    await addColumnIfMissing(
      conn,
      'users',
      'avatar_public_id',
      "ALTER TABLE users ADD COLUMN avatar_public_id VARCHAR(255) NOT NULL DEFAULT '' AFTER avatar_url"
    );
  },
};
