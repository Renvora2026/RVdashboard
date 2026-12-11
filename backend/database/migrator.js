import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export const columnExists = async (conn, tableName, columnName) => {
  const [rows] = await conn.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
};

export const indexExists = async (conn, tableName, indexName) => {
  const [rows] = await conn.query(
    `SELECT index_name FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1`,
    [tableName, indexName]
  );
  return rows.length > 0;
};

export const constraintExists = async (conn, tableName, constraintName) => {
  const [rows] = await conn.query(
    `SELECT constraint_name FROM information_schema.table_constraints
     WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ? LIMIT 1`,
    [tableName, constraintName]
  );
  return rows.length > 0;
};

export const addColumnIfMissing = async (conn, tableName, columnName, alterSql) => {
  if (!(await columnExists(conn, tableName, columnName))) {
    await conn.query(alterSql);
  }
};

export const addIndexIfMissing = async (conn, tableName, indexName, alterSql) => {
  if (!(await indexExists(conn, tableName, indexName))) {
    await conn.query(alterSql);
  }
};

export const addConstraintIfMissing = async (conn, tableName, constraintName, alterSql) => {
  if (!(await constraintExists(conn, tableName, constraintName))) {
    await conn.query(alterSql);
  }
};

const helpers = {
  columnExists,
  indexExists,
  constraintExists,
  addColumnIfMissing,
  addIndexIfMissing,
  addConstraintIfMissing,
};

export const runMigrations = async (pool) => {
  const conn = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [lockRows] = await conn.query("SELECT GET_LOCK('renvora_migrations', 15) AS locked");
    lockAcquired = Boolean(lockRows[0]?.locked);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        version VARCHAR(120) NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [appliedRows] = await conn.query('SELECT version FROM schema_migrations');
    const appliedSet = new Set(appliedRows.map((r) => r.version));

    if (!fs.existsSync(MIGRATIONS_DIR)) {
      return [];
    }

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort();

    const newlyApplied = [];

    for (const file of files) {
      const fileUrl = pathToFileURL(path.join(MIGRATIONS_DIR, file)).href;
      const mod = await import(fileUrl);
      const migration = mod.default || mod;
      const version = migration.version || file.replace(/\.js$/, '');
      const name = migration.name || version;

      if (appliedSet.has(version)) {
        continue;
      }

      console.log(`Applying MySQL migration: ${version} (${name})...`);
      await migration.up(conn, helpers);
      await conn.query('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [
        version,
        name,
      ]);
      newlyApplied.push(version);
      console.log(`Applied MySQL migration: ${version}`);
    }

    return newlyApplied;
  } finally {
    if (lockAcquired) {
      try {
        await conn.query("SELECT RELEASE_LOCK('renvora_migrations')");
      } catch (_e) {
        // Ignore lock release failure on closed connection
      }
    }
    conn.release();
  }
};
