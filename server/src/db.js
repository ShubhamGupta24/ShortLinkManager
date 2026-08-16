import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error(
    'Missing DATABASE_URL. Copy .env.example to .env and set it to your Neon connection string.'
  );
  process.exit(1);
}

// Neon requires SSL. `sslmode=require` in the connection string is usually enough,
// but we set this explicitly so it also works if that param is missing.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle Postgres client', err);
});
