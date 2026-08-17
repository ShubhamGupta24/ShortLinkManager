// Optional AI bonus feature: turns 7 days of click counts into a one/two
// sentence plain-English summary. Uses an OpenRouter free model if
// OPENROUTER_API_KEY is set. If no key is present, returns null and the
// caller falls back to a canned, still-useful message — the app must work
// with no key configured.
//
// OpenRouter's free-tier model lineup changes frequently (providers add and
// pull :free models with no notice), so a single hardcoded model id is
// fragile. Instead we try a short list of candidates in order and use the
// first one that actually responds — one delisted model no longer breaks
// the feature.

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Ordered by preference. If OpenRouter delists one of these, add its
// replacement to the list — check https://openrouter.ai/models?max_price=0
// for what's currently live. (Last verified: Aug 2026 — three previous
// candidates here had been quietly moved to paid-only; gpt-oss-20b was
// confirmed live, just transiently rate-limited on a shared free pool.)
const CANDIDATE_MODELS = [
  'openai/gpt-oss-20b:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
];

async function callModel(model, apiKey, prompt, { retryOn429 = true } = {}) {
  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 120,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (res.status === 429 && retryOn429) {
    // Transient shared-pool rate limit — worth one short retry before
    // giving up on this model and moving to the next candidate.
    console.error(`OpenRouter rate-limited ${model}, retrying once in 2s...`);
    await new Promise((r) => setTimeout(r, 2000));
    return callModel(model, apiKey, prompt, { retryOn429: false });
  }

  if (!res.ok) {
    const body = await res.text();
    console.error(`OpenRouter request failed for ${model}:`, res.status, body);
    return null;
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content?.trim() || null;
}

export async function summarizeClicks({ slug, destinationUrl, dailyCounts, total }) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const prompt = `You summarize link-click analytics for a marketing team in 1-2 short, plain-English sentences. No preamble, no markdown, just the sentences.

Link: /r/${slug} -> ${destinationUrl}
Total clicks in the last 7 days: ${total}
Daily counts (oldest to newest): ${dailyCounts.map((d) => `${d.date}: ${d.count}`).join(', ')}

Write the summary now.`;

  for (const model of CANDIDATE_MODELS) {
    try {
      const text = await callModel(model, apiKey, prompt);
      if (text) return text;
      // A falsy result (including a handled non-OK response) means this
      // model didn't work — move on to the next candidate.
    } catch (err) {
      console.error(`OpenRouter request errored for ${model}:`, err.message);
      // Network/timeout error on this model — try the next one.
    }
  }

  // Every candidate failed. Caller falls back to the canned summary.
  console.error('All OpenRouter candidate models failed — falling back to canned summary.');
  return null;
}