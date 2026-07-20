import mysql from 'mysql2/promise';

const globalForDb = globalThis as unknown as { _aoPool?: mysql.Pool };

const pool =
  globalForDb._aoPool ??
  mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'ao-quests',
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true,
    charset: 'utf8mb4',
  });

if (process.env.NODE_ENV !== 'production') globalForDb._aoPool = pool;

export default pool;

export async function q<T = any>(sql: string, params?: any): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}
