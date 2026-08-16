# Decisions

## Required choices

1. **Taken custom slugs:** reject the request with HTTP 409 and a clear message. Silent mutation would make campaign links surprising.
2. **Cap timing and concurrency:** check and record the click before issuing the redirect. Both operations run in one SQLite transaction, so exactly one concurrent request can claim the last click; every later request receives 410.
3. **Capped stats:** keep them visible. A cap means delivery ended, not that performance data should disappear.
4. **Timezone:** UTC. It is unambiguous for a distributed marketing team and makes daily reporting consistent.

## Tradeoff to revisit

SQLite and counting rows inside the transaction are ideal for this local single-user tool. At high traffic, I would store an incrementing counter, use a stronger transactional database such as Postgres, and add aggregated daily metrics.

## Unfinished

No AI bonus feature was added. The core app has no external API dependency and works without keys.

## AI use

I used Codex to help scaffold the React/TypeScript UI, Express API, styles, and documentation, then reviewed the resulting implementation and the concurrency/cap behavior.
