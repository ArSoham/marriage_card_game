# Marriage · Vandol Edition

Real-time multiplayer Nepali Marriage card game for 2–5 friends. No accounts: pick a nickname, create a room, share the link.

## Run locally (no setup)

```bash
npm install
npm run dev            # http://localhost:3000
```

Without `DATABASE_URL`, rooms live in memory (fine for local play; lost on restart).
To play with friends on the same Wi-Fi: `npm run dev -- -H 0.0.0.0` and share `http://<your-LAN-IP>:3000`.

## Deploy (Supabase + Vercel)

1. **Supabase**: create a project. In *Project Settings → Database → Connection string*, copy the
   **Session pooler** URI (port 5432) and fill in your DB password. From *Project Settings → API*, copy the
   Project URL and the `anon` key. Tables are created automatically on the first request (or run `supabase/schema.sql`).
2. **Vercel**: import this folder (`npx vercel` or via GitHub), then add environment variables:
   - `DATABASE_URL`: the pooler URI
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`: for instant realtime updates
   - `SUPABASE_SERVICE_ROLE_KEY` (optional, server only)
3. Redeploy, open the URL, create a room, send the invite link.

## How it works

- `src/lib/game/`: pure rules engine (melds, Tiplu/Maal, turn validation, scoring for Murder mode) and
  `view.ts`, which builds each player's private view: opponents' hands and an unseen Tiplu never leave the server.
- `src/lib/server/`: storage. Every action runs inside a Postgres transaction holding a row lock (`select … for update`),
  so simultaneous clicks can't double-draw; action ids make retries idempotent.
- Realtime: after each change the server sends a Supabase Realtime broadcast ping (no card data); clients then fetch
  their own view. Clients also poll every few seconds, which doubles as the online/away heartbeat.
- If the current player goes away for 45s, anyone can auto-play their turn (draw + discard) so the game never stalls.

## Rules (from rules.pdf)

- 3 decks, 156 cards, no printed jokers. 21 cards each.
- Tunnelas exposed before your first draw earn points (normal 5, joker 10); they pay only once you have seen.
- See the Maal with 3 pure sequences / tunnelas, or 7 dublees. The first to see picks the Tiplu at random.
- Poplu / Jhiplu are one above / below the Tiplu in its suit (Ace above King). The Tiplu's rank in other suits are
  ordinary jokers (wild, no points). Wild cards can't complete a tunnela or a dublee.
- Every meld is 3 cards. After seeing, make 4 more melds and throw your last card to go out (or an 8th dublee).
  Seen players can't pick up a discarded wild card.
- Default points (editable): Tiplu 3, two 7 · Poplu/Jhiplu 2/5/10 · Marriage 10, two 30 · winner gets 3 from each
  seen and 10 from each unseen player (+5 each for 8 dublees). Only seen players score Maal.
- Mode: Murder only (unseen players' Maal doesn't count).

## Playing

- Everything is dragged: deck or discard card into your hand to draw, a card anywhere onto the table to throw (it flies to the pile).
  Throwing your last card when everything is melded finishes the round.
- Run / Dub / Arrange (left of your hand) separate sequences, dublees, or arrange all melds.
- Top bar: Maal (after seeing), move history (top right), points, and the fun panel (Nepali slang, emoji, chat).

## Tests

```bash
npm test
```
