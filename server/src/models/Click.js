import { pool } from '../db.js';

export const ClickModel = {
  async create(linkId, referrer) {
    await pool.query(`INSERT INTO clicks (link_id, referrer) VALUES ($1, $2)`, [
      linkId,
      referrer || null,
    ]);
  },

  // Clicks per day, last 7 days, bucketed in UTC. Returns a map of
  // 'YYYY-MM-DD' -> count for days that had at least one click.
  async dailyCountsLast7Days(linkId) {
    const result = await pool.query(
      `SELECT to_char(date_trunc('day', clicked_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS count
       FROM clicks
       WHERE link_id = $1
         AND clicked_at >= now() - interval '7 days'
       GROUP BY 1
       ORDER BY 1`,
      [linkId]
    );
    return Object.fromEntries(result.rows.map((r) => [r.day, r.count]));
  },
};

// Zero-fills the trailing 7 UTC days (including today) from a day->count map.
export function buildLast7DaySeries(countsByDay) {
  const dailyCounts = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dailyCounts.push({ date: key, count: countsByDay[key] || 0 });
  }
  const total = dailyCounts.reduce((sum, d) => sum + d.count, 0);
  return { dailyCounts, total };
}
