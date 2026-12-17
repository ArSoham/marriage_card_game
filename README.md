# Marriage · Vandol Edition

A real-time multiplayer version of **Marriage**, the Nepali 3-deck rummy game, for 2–5 friends.
No accounts: pick a nickname, create a room, send the link.

**Play:** https://marriage-card-game-one.vercel.app
**Rules:** [Marriage – Vandol Edition Rulebook (PDF)](docs/Marriage-Vandol-Edition-Rulebook.pdf)

## Features

- Live multiplayer rooms (2–5 players) with invite links, reconnect and auto-play for players who drop off.
- Everything is dragged: pull the deck or discard card to draw, drop a card anywhere on the table to throw.
- **Run / Dub / Arrange** buttons sort your hand into sequences, pairs or full melds.
- **Show** lets you pick which cards to lay down. Once seen, the glowing **MAAL** card appears on the table.
- Exposed tunnelas, move history with card pictures, a points table and an end-of-round breakdown.
- Fun panel: Nepali slang shout-outs, emoji bursts, stickers, chat, and things to throw at friends.
- Server-authoritative: the server checks every move, and no one ever receives another player's cards.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Without `DATABASE_URL`, rooms are kept in memory, which is fine for local play but lost on restart.
To play with friends on the same Wi-Fi, run `npm run dev -- -H 0.0.0.0` and share `http://<your-LAN-IP>:3000`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm test` | Rules engine unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run e2e -- 3` | Play a 3-player game in real browsers (needs a running server; `BASE=<url>` to test a deployment) |
| `npm run rulebook` | Rebuild the PDF rulebook from `docs/rulebook.html` |

## Deploy (Supabase + Vercel)

1. **Supabase:** create a project. Copy the **Session pooler** connection string (port 5432) from
   *Project Settings → Database*, plus the Project URL and `anon` key from *Project Settings → API*.
   Tables are created on the first request (or run `supabase/schema.sql`).
2. **Vercel:** import the repo and set the variables from `.env.example`:
   `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and optionally `SUPABASE_SERVICE_ROLE_KEY`).
   Functions are pinned to `sin1` in `vercel.json`, next to the database.
3. Every push to `main` deploys automatically.

## Project structure

```
src/
  app/              Next.js pages (home, room) and API routes (/api/rooms, /api/session, /api/health)
  components/       UI: GameTable, Hand (drag and drop), Lobby, TableHud (history, fun panel), Overlays, PlayingCard
  lib/game/         Pure rules engine: cards, melds, scoring, turn logic (engine.ts), per-player views (view.ts)
  lib/server/       Storage (Postgres or in-memory), auth tokens, realtime pings
  lib/client/       Room hook, session, sounds
  lib/stickers.ts   Slang, emoji, stickers and throwables
tests/              Unit tests for the engine, hand grouping and hints
scripts/            Browser end-to-end test and rulebook builder
docs/               Rulebook source (HTML) and PDF
supabase/           Database schema
```

## How it works

- **Rules engine** (`src/lib/game`) is pure TypeScript with no UI. `applyAction` validates and applies every move;
  `viewFor` builds what one player may see. Opponents' hands, the deck and an unseen Tiplu never leave the server.
- **Storage:** each action runs in a Postgres transaction with a row lock (`select … for update`), so two quick
  clicks can't double-draw. Action ids make retries safe.
- **Realtime:** after a change the server sends a Supabase broadcast ping with no card data. Clients then fetch their
  own view, and also poll every few seconds as a fallback and online heartbeat.
- **Database connections:** the Supabase session pooler allows 15 clients, so each server instance keeps at most 2,
  closed after 2 seconds idle.

## Rules in short

Full rules with examples are in the [rulebook](docs/Marriage-Vandol-Edition-Rulebook.pdf).

- 3 decks (156 cards), 21 each. Every meld is exactly 3 cards.
- Show 3 pure sequences or tunnelas (or 7 dublees) to see the Maal. The first to show picks the Tiplu.
- Poplu and Jhiplu are one above and one below the Tiplu. The Tiplu's rank in other suits are jokers.
- After seeing, make 4 more melds and throw your last card to win (or complete an 8th dublee).
- **Murder mode:** only seen players score Maal. The winner gets 3 from each seen player and 10 from each unseen one,
  and everyone settles Maal differences. Point values are editable in the lobby.
