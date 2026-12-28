import pg from 'pg';
const { Pool } = pg;
export const databaseConfigured = Boolean(process.env.DATABASE_URL);
export const pool = databaseConfigured
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000
    })
  : {
      query: async () => { throw new Error('DATABASE_URL is not configured'); }
    };
