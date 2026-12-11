import { initDatabase, getPool } from '../config/db.js';
import { ensureDefaultAdmin } from '../middleware/auth.js';

const main = async () => {
  try {
    await initDatabase();
    await ensureDefaultAdmin();
    console.log('Migrations finished successfully.');
    await getPool().end();
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  }
};

main();
