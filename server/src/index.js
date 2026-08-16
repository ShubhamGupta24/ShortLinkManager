import dotenv from 'dotenv';
import { createApp } from './app.js';

// Entrypoint: config -> create app -> listen
// The optional AI summary endpoint (below) uses `OPENROUTER_API_KEY` if set.
// The app is intentionally minimal so it can be mounted in tests via `createApp()`.
dotenv.config();

const PORT = process.env.PORT || 3001;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Short Link Manager API listening on http://localhost:${PORT}`);
});

// ---------- AI summary (optional bonus feature) ----------
// This endpoint duplicates the helper in `src/ai.js` for quick testing in the
// demo. It calls OpenRouter only when `OPENROUTER_API_KEY` is present and
// falls back to a canned message otherwise. Keep this endpoint optional so
// the app works without third-party credentials.
import { pool } from './db.js';

app.get('/api/links/:id/summary', async (req, res) => {
  try {
    const linkRes = await pool.query('SELECT * FROM links WHERE id = $1', [req.params.id]);
    if (linkRes.rowCount === 0) return res.status(404).json({ error: 'Link not found' });
    const link = linkRes.rows[0];

    const statsRes = await pool.query(
      `SELECT to_char(date_trunc('day', clicked_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, COUNT(*)::int AS clicks
       FROM clicks WHERE link_id = $1 AND clicked_at >= now() - interval '7 days'
       GROUP BY 1 ORDER BY 1`,
      [req.params.id]
    );
    const total = statsRes.rows.reduce((sum, r) => sum + r.clicks, 0);

    let aiSummary = null;
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (apiKey) {
      try {
        const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: 'meta-llama/llama-3.1-8b-instruct:free',
            messages: [{
              role: 'user',
              content: `Summarize this link's 7-day click performance in 1-2 short, plain-English sentences. No preamble.\n\nLink: /r/${link.slug} -> ${link.destination_url}\nTotal clicks: ${total}\nDaily counts: ${statsRes.rows.map(r => `${r.day}: ${r.clicks}`).join(', ')}`,
            }],
            max_tokens: 120,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (orRes.ok) {
          const data = await orRes.json();
          aiSummary = data?.choices?.[0]?.message?.content?.trim() || null;
        } else {
          console.error('OpenRouter failed:', orRes.status, await orRes.text());
        }
      } catch (err) {
        console.error('OpenRouter error:', err.message);
      }
    }

    const summary = aiSummary || (total === 0
      ? `No clicks recorded on /r/${link.slug} in the last 7 days.`
      : `/r/${link.slug} recorded ${total} click${total === 1 ? '' : 's'} over the last 7 days.`);

    res.json({ summary, aiGenerated: Boolean(aiSummary) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate summary' });
  }
});