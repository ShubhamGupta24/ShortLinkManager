import { pool } from '../db.js';

// Model helpers for `links` table.
// - `serialize` converts DB rows to the API shape used by the client.
// - `registerClickIfAllowed` performs an atomic, race-safe increment while
//   enforcing `click_cap` and `disabled` checks in a single UPDATE ... RETURNING.
export function serialize(row) {
  const status = row.disabled
    ? 'disabled'
    : row.click_cap != null && row.click_count >= row.click_cap
      ? 'capped'
      : 'active';
  return {
    id: row.id,
    slug: row.slug,
    destinationUrl: row.destination_url,
    clickCap: row.click_cap,
    clickCount: row.click_count,
    disabled: row.disabled,
    status,
    createdAt: row.created_at,
  };
}

export const LinkModel = {
  async slugExists(slug) {
    const result = await pool.query('SELECT 1 FROM links WHERE slug = $1', [slug]);
    return result.rowCount > 0;
  },

  async create({ slug, destinationUrl, clickCap }) {
    const result = await pool.query(
      `INSERT INTO links (slug, destination_url, click_cap)
       VALUES ($1, $2, $3) RETURNING *`,
      [slug, destinationUrl, clickCap]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await pool.query('SELECT * FROM links WHERE id = $1', [id]);
    return result.rows[0] || null;
  },

  async findBySlug(slug) {
    const result = await pool.query('SELECT * FROM links WHERE slug = $1', [slug]);
    return result.rows[0] || null;
  },

  async list({ search, page, pageSize }) {
    const offset = (page - 1) * pageSize;
    const whereClause = search ? `WHERE slug ILIKE $1 OR destination_url ILIKE $1` : '';
    const params = search ? [`%${search}%`] : [];

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM links ${whereClause}`,
      params
    );
    const total = countResult.rows[0].total;

    const listParams = [...params, pageSize, offset];
    const listResult = await pool.query(
      `SELECT * FROM links ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );

    return { rows: listResult.rows, total };
  },

  async setDisabled(id, disabled) {
    const result = await pool.query(
      'UPDATE links SET disabled = $1 WHERE id = $2 RETURNING *',
      [disabled, id]
    );
    return result.rows[0] || null;
  },

  async delete(id) {
    const result = await pool.query('DELETE FROM links WHERE id = $1 RETURNING id', [id]);
    return result.rowCount > 0;
  },

  // Atomic, race-safe: only increments while under the cap (or uncapped) and
  // not disabled. Returns the updated row, or null if the request lost the
  // race / the link is capped or disabled. See DECISIONS.md.
  async registerClickIfAllowed(id) {
    const result = await pool.query(
      `UPDATE links
       SET click_count = click_count + 1
       WHERE id = $1
         AND disabled = FALSE
         AND (click_cap IS NULL OR click_count < click_cap)
       RETURNING *`,
      [id]
    );
    return result.rows[0] || null;
  },
};
