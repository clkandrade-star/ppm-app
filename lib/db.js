import 'server-only';
import { Pool } from 'pg';

// Runs only on the server. DATABASE_URL comes from .env.local (local) or
// Vercel Environment Variables (deployed); it is never sent to the browser.
// Clean up common paste mistakes: spaces, quotes, invisible characters, or "DATABASE_URL=" in the value.
const url = (process.env.DATABASE_URL || '')
  .replace(/^[\s"'\uFEFF\u00A0\u200B]*(DATABASE_URL\s*=\s*)?["']?/, '')
  .replace(/["'\s\u00A0\u200B]+$/, '');
const isLocal = !url || /localhost|127\.0\.0\.1|host=\/tmp/.test(url);

const globalForPool = globalThis;
export const pool =
  globalForPool._ppmPool ??
  new Pool({
    connectionString: url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 3,
  });
if (process.env.NODE_ENV !== 'production') globalForPool._ppmPool = pool;

export async function query(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows;
}

// Runs fn(client) inside BEGIN/COMMIT; rolls back on any error.
export async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Business-rule violation: shown to the user as a validation message.
export class RuleError extends Error {}
