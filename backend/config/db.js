import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { runMigrations } from '../database/migrator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
dotenv.config();

const DB_CONFIG = {
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'employee_management',
  allowPublicKeyRetrieval: process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
  ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
};

let pool;

export const getPool = () => {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      database: DB_CONFIG.database,
      allowPublicKeyRetrieval: DB_CONFIG.allowPublicKeyRetrieval,
      ssl: DB_CONFIG.ssl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: ['DATE'],
    });
  }
  return pool;
};

export const query = async (sql, params = []) => {
  const [rows] = await getPool().execute(sql, params);
  return rows;
};

export const initDatabase = async () => {
  try {
    await getPool().query('SELECT 1');
  } catch (err) {
    if (err.code === 'ER_BAD_DB_ERROR' && process.env.MYSQL_AUTO_CREATE_DB !== 'false') {
      const adminConn = await mysql.createConnection({
        host: DB_CONFIG.host,
        port: DB_CONFIG.port,
        user: DB_CONFIG.user,
        password: DB_CONFIG.password,
        allowPublicKeyRetrieval: DB_CONFIG.allowPublicKeyRetrieval,
        ssl: DB_CONFIG.ssl,
      });

      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await adminConn.end();
    } else {
      throw err;
    }
  }

  const applied = await runMigrations(getPool());
  console.log(
    `MySQL connected (${DB_CONFIG.database}). ${
      applied.length ? `Applied ${applied.length} migration(s): ${applied.join(', ')}` : 'Schema up to date.'
    }`
  );
};
