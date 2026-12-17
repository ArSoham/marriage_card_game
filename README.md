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

- `src/lib/game/`: pure rules engine (melds, Tiplu/Maal, turn validation, scoring for Standard/Murder/Kidnap) and
  `view.ts`, which builds each player's private view: opponents' hands and an unseen Tiplu never leave the server.
- `src/lib/server/`: storage. Every action runs inside a Postgres transaction holding a row lock (`select … for update`),
  so simultaneous clicks can't double-draw; action ids make retries idempotent.
- Realtime: after each change the server sends a Supabase Realtime broadcast ping (no card data); clients then fetch
  their own view. Clients also poll every few seconds, which doubles as the online/away heartbeat.
- If the current player goes away for 45s, anyone can auto-play their turn (draw + discard) so the game never stalls.

## Rules (Nepali / Bhoos style)

Based on Bhoos' guide (bhoos.games/blog/learn-to-play-the-best-marriage-card-game).

- 3 decks + 3 printed jokers ("Man" cards) = 159 cards (host can turn Man cards off). 21 cards each.
- See the Maal with 3 pure sequences / tunnelas, or 7 dublees. The first to see picks the Tiplu from the stock (never a Man card).
- Wild after seeing: Tiplu, Poplu, Jhiplu, Alter (same rank and colour), ordinary jokers (same rank, other colour), Man cards.
  Jokers can't complete a dublee. Three Man cards make a tunnela.
- Sequences are 3+ cards; Ace high or low, not in the middle. Finish by melding everything (sequences, trials, tunnelas)
  plus one discard, or with an 8th dublee.
- Default points (all editable): Tiplu 3/8 · Poplu, Jhiplu 2/5/10 · Alter, Man 5/15/25 · Marriage 15/50 ·
  Tunnela: normal 5, joker 10, poplu/jhiplu 20, alter/man 35 · winner gets 3 from each seen and 10 from each unseen player.
- Modes: Standard, Murder (unseen players' Maal doesn't count), Kidnap (winner takes unseen players' Maal).

## Playing

- Drag cards sideways to reorder them or to build groups; each group is labelled live (pure sequence, trial, dublee,
  or why it is invalid: tap the red label). Wand = auto-arrange, ♠♥ = sort by suit, A→Z = sort by rank, ↶ = undo.
- Tap cards to select; with 2+ selected, Group puts them together. Drag a card onto the discard pile to throw it,
  or drag the stock / discard card into your hand to draw.
- The top bar counts your Maal by type (Tiplu, Poplu, Jhiplu, Alter, Joker, Man); before seeing it shows how many
  pure sequences / dublees you have toward a Show.
- Chat, stickers, throwables, sound on/off and the invite link (tap the room code) are in the top bar.

## Tests

```bash
npm test
```
