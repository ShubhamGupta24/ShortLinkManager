# Decisions

## Required choices (answers)

1. **Custom slugs:** reject with HTTP 409 and a clear message when a requested slug is already taken. Silent mutation or auto-renaming would surprise campaign users.
2. **Click cap & concurrency:** claim a click atomically using a single UPDATE ... RETURNING (Postgres). This makes the cap check + increment race-safe so only one concurrent request can take the last allowed click; later requests return 410.
3. **Capped stats visibility:** keep click history and stats visible even after a link is capped — a cap indicates delivery ended, not that historical performance should be hidden.
4. **Timezone:** UTC for daily buckets and reporting to avoid ambiguity across distributed teams.

## Tradeoff to revisit with more time

We denormalize `click_count` on the `links` row and use an atomic transactional UPDATE to enforce caps. At very high write volume this design can become a scalability bottleneck. With more time I'd evaluate a hybrid approach: push raw clicks to a fast ingest (Redis/stream/Kafka), maintain an eventually-consistent counter for reporting, and reserve strict counts only when enforcing caps (or use Redis INCR+Lua/optimistic reservation patterns). This reduces DB write contention at the cost of added system complexity and eventual consistency tradeoffs.

## Anything unfinished

- Runtime verification of the seed/migration on your local environment (I inspected the scripts but did not run them here).  
- End-to-end automated tests for redirects, cap races, and pagination are not present — I generated manual curl test inputs you can run.  
- The AI summary feature is implemented to call OpenRouter when `OPENROUTER_API_KEY` is provided; no key is required and the code falls back to a canned message, but optional integration/testing remains.

## How AI was used

- I used the assistant to review and summarize the code (controllers, models, migrate, seed), to generate conservative API test inputs and curl commands, and to draft this `DECISIONS.md` content.  
- AI helped identify the atomic-update pattern for caps and suggested tradeoffs (Redis/streams) to consider for scaling.

If you want, I can run the migrations + seed and execute a few of the curl tests against your local server and report the outputs.
