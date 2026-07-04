# Coach — personal health & fitness agent

One place for training, eating, sleep and recovery: an AI running coach + nutritionist
that reads your **Oura** biomarkers and **Strava** runs, chats with you, logs your food,
writes and adapts your training plan, and proactively briefs you every morning.

Three surfaces:

- **Dashboard** — sleep stages & scores, HRV / resting HR trends, weekly training load
  vs plan, nutrition macros, recent runs, this week's plan.
- **Chat** — the coach agent. It pulls your real data via tools, logs meals you describe
  in plain language, sets goals, and writes training plans into the database.
- **Briefings** — auto-generated morning briefing (sleep + readiness + today's workout,
  readiness-adjusted) and a Sunday weekly review that plans next week.

## Quick start (demo mode, no wearable credentials needed)

```bash
npm install
cp .env.example .env.local        # then set ANTHROPIC_API_KEY
npx drizzle-kit push              # create data/coach.db
npx tsx scripts/seed.ts           # 90 days of realistic demo data
MOCK_MODE=1 npm run dev           # or set MOCK_MODE=1 in .env.local
```

Open http://localhost:3000 — the dashboard is populated, and the chat works against the
seeded data (`ANTHROPIC_API_KEY` is the only required secret; the LLM is the one thing
that isn't mocked).

Try in chat:

- "How did I sleep this week?"
- "I had a chicken burrito and a coke for lunch"
- "Help me set a running goal" → then "build me a training plan for it"
- "My readiness is low today — should I still do the tempo run?"

## Connecting real data

### Oura

1. Create a Personal Access Token at https://cloud.ouraring.com/personal-access-tokens
2. Put it in `.env.local` as `OURA_PAT`, set `MOCK_MODE=0`
3. Hit **Sync now** on the dashboard (first sync backfills 90 days)

### Strava

1. Create an API application at https://www.strava.com/settings/api —
   set **Authorization Callback Domain** to `localhost`
2. Put `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` in `.env.local`
3. Click **Connect Strava** on the dashboard (one-time OAuth; rotating tokens are
   stored in the database, not in env)

Sync runs on demand (dashboard button), before each morning briefing, and the agent can
trigger it mid-conversation. Syncs are incremental with a 7-day overlap window and
idempotent upserts — running twice changes nothing.

## Briefings

`node-cron` inside the Next.js server process (see `src/instrumentation.ts`):

- Morning briefing daily at 6:30 (`BRIEFING_MORNING_CRON`)
- Weekly review Sunday 18:00 (`BRIEFING_WEEKLY_CRON`) — also writes next week's plan
- Catch-up on boot: if the machine was asleep at 6:30, today's briefing generates when
  the server starts

Manual trigger: buttons on `/briefings`, or
`curl -X POST 'localhost:3000/api/briefings/generate?type=morning'`.

## Architecture

- **Next.js 15** (App Router, TypeScript), single process — UI, API routes and cron
- **SQLite** at `data/coach.db` via **Drizzle ORM** (`src/lib/db/schema.ts`, 11 tables)
- **Anthropic Messages API** with a streaming tool-use loop (`src/lib/agent/loop.ts`);
  13 zod-validated tools over the local DB (`src/lib/agent/tools.ts`)
- Charts: **Recharts**; markdown: react-markdown

```
src/lib/integrations/   oura.ts · strava.ts (OAuth + token rotation) · mock.ts
src/lib/sync/           incremental idempotent sync + plan↔activity matching
src/lib/agent/          tools · system-prompt · streaming loop
src/lib/briefings/      morning/weekly generation (reuses the agent loop)
src/app/api/            chat (SSE) · sync · briefings/generate · strava/{connect,callback}
```

## Development

```bash
npm run dev        # dev server
npm test           # vitest: sync idempotency, token rotation, date windows, tool validation
npm run build      # production build
npx drizzle-kit push   # apply schema changes to the local db
```

Set `APP_PASSWORD` in `.env.local` to require HTTP Basic auth (user `coach`) if you
expose the app beyond localhost.
