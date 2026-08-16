// Migration script: creates the minimal schema required by the app.
// Run with: `node src/migrate.js` (package script: `npm run migrate`).
//
// Schema notes:
// - `links` stores short-link metadata and a denormalized `click_count`.
// - `clicks` stores individual click events with timestamps and optional referrers.
// - Indexes are created to speed lookups by `link_id`, `clicked_at`, and `slug`.
import { pool } from './db.js';

const sql = `
CREATE TABLE IF NOT EXISTS links (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  destination_url TEXT NOT NULL,
  click_cap INTEGER,
  click_count INTEGER NOT NULL DEFAULT 0,
  disabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clicks (
  id SERIAL PRIMARY KEY,
  link_id INTEGER NOT NULL REFERENCES links(id) ON DELETE CASCADE,
  clicked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  referrer TEXT
);

CREATE INDEX IF NOT EXISTS idx_clicks_link_id ON clicks(link_id);
CREATE INDEX IF NOT EXISTS idx_clicks_clicked_at ON clicks(clicked_at);
CREATE INDEX IF NOT EXISTS idx_links_slug ON links(slug);
`;

async function main() {
  console.log('Running migration...');
  await pool.query(sql);
  console.log('Done. Tables ready: links, clicks');
  await pool.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
