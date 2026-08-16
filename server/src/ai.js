// Optional AI bonus feature: turns 7 days of click counts into a one/two
// sentence plain-English summary. Uses an OpenRouter free model if
// OPENROUTER_API_KEY is set. If no key is present, returns null and the
// caller falls back to a canned, still-useful message — the app must work
// with no key configured.

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = 'meta-llama/llama-3.1-8b-instruct:free';

export async function summarizeClicks({ slug, destinationUrl, dailyCounts, total }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const prompt = `You summarize link-click analytics for a marketing team in 1-2 short, plain-English sentences. No preamble, no markdown, just the sentences.

Link: /r/${slug} -> ${destinationUrl}
Total clicks in the last 7 days: ${total}
Daily counts (oldest to newest): ${dailyCounts.map((d) => `${d.date}: ${d.count}`).join(', ')}

Write the summary now.`;

  try {
    const res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 120,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      console.error('OpenRouter request failed:', res.status, await res.text());
      return null;
    }

    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch (err) {
    console.error('OpenRouter request errored:', err.message);
    return null;
  }
}
