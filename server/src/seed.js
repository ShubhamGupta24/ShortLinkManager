// Populates the database with a handful of realistic links and backdated
// clicks so the UI has realistic sample data for list/detail views, search,
// pagination, and the 7-day chart. Safe to re-run — the script wipes
// existing `clicks` and `links` rows first and resets the SERIAL sequences
// so IDs are predictable across runs. This script targets Postgres.
import { pool } from './db.js';

const LINKS = [
  {
    slug: 'summer-sale',
    destinationUrl:
      'https://shop.example.com/collections/summer-2026/sale?utm_source=newsletter&utm_medium=email&utm_campaign=summer_sale_26',
    clickCap: null,
    disabled: false,
  },
  {
    slug: 'build-time',
    destinationUrl: 'https://blog.example.com/posts/how-we-cut-our-build-time-by-80-percent',
    clickCap: null,
    disabled: false,
  },
  {
    slug: 'webinar',
    destinationUrl: 'https://example.com/webinar/register?id=99321&ref=partner',
    clickCap: 25,
    disabled: false,
  },
  {
    slug: 'q3-report',
    destinationUrl: 'https://example.com/reports/q3-2026-investor-update.pdf',
    clickCap: 10,
    disabled: false, // will be pushed over cap below, so status = capped
  },
  {
    slug: 'old-promo',
    destinationUrl: 'https://shop.example.com/promo/spring-clearance',
    clickCap: null,
    disabled: true, // demonstrates the disabled state
  },
  {
    slug: 'app-download',
    destinationUrl: 'https://apps.example.com/download?platform=ios',
    clickCap: null,
    disabled: false, // 0 clicks, demonstrates the empty/zero state
  },
];

// Roughly how many clicks to backdate into the last 7 days per link.
const CLICK_PROFILE = {
  'summer-sale': [3, 8, 5, 12, 20, 34, 41], // ramping up, oldest -> newest
  'build-time': [10, 6, 4, 3, 2, 1, 1], // tapering off
  webinar: [2, 3, 4, 5, 6, 4, 1], // capped at 25 total below
  'q3-report': [4, 4, 3, 2, 1, 1, 0], // will exceed its cap of 10
  'old-promo': [1, 0, 0, 0, 0, 0, 0], // disabled, has some history
  'app-download': [0, 0, 0, 0, 0, 0, 0], // no clicks yet
};

const REFERRERS = [
  'https://twitter.com/',
  'https://www.linkedin.com/',
  'https://mail.google.com/',
  null,
  'https://www.google.com/',
];

function randomReferrer() {
  return REFERRERS[Math.floor(Math.random() * REFERRERS.length)];
}

async function main() {
  console.log('Seeding dummy data...');

  await pool.query('DELETE FROM clicks');
  await pool.query('DELETE FROM links');
  // Reset auto-increment ids so ids are predictable across re-runs.
  // The sequence names (links_id_seq / clicks_id_seq) match Postgres SERIAL
  // defaults; if you change the DB or column types, update these accordingly.
  await pool.query('ALTER SEQUENCE links_id_seq RESTART WITH 1');
  await pool.query('ALTER SEQUENCE clicks_id_seq RESTART WITH 1');

  for (const link of LINKS) {
    const { rows } = await pool.query(
      `INSERT INTO links (slug, destination_url, click_cap, disabled)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [link.slug, link.destinationUrl, link.clickCap, link.disabled]
    );
    const linkId = rows[0].id;

    const dailyCounts = CLICK_PROFILE[link.slug] ?? [];
    let totalClicks = 0;

    for (let daysAgo = 6; daysAgo >= 0; daysAgo--) {
      const count = dailyCounts[6 - daysAgo] ?? 0;
      for (let i = 0; i < count; i++) {
        // Spread click timestamps randomly through that day.
        const hoursIntoDay = Math.random() * 24;
        await pool.query(
          `INSERT INTO clicks (link_id, clicked_at, referrer)
           VALUES ($1, now() - ($2 || ' days')::interval + ($3 || ' hours')::interval, $4)`,
          [linkId, daysAgo, hoursIntoDay.toFixed(2), randomReferrer()]
        );
        totalClicks++;
      }
    }

    await pool.query('UPDATE links SET click_count = $1 WHERE id = $2', [totalClicks, linkId]);
    console.log(`  /r/${link.slug} — ${totalClicks} clicks${link.clickCap ? ` (cap ${link.clickCap})` : ''}`);
  }

  console.log('Done. Seeded 6 links with backdated clicks.');
  await pool.end();
}

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
