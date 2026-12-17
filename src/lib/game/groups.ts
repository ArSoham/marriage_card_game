import { CardId, cardKey, isMan, isWild, maalRole, parseCard, SUITS } from "./cards";
import { classifyMeld, findTriples, isDublee, isTriplet, openingKind } from "./melds";

export type MaalCounts = Record<"tiplu" | "poplu" | "jhiplu" | "joker", number>;

// How many of each wild card a player holds (only meaningful once the Tiplu is known).
export function maalCounts(cards: CardId[], tiplu: CardId | null): MaalCounts {
  const out: MaalCounts = { tiplu: 0, poplu: 0, jhiplu: 0, joker: 0 };
  for (const c of cards) {
    const r = maalRole(c, tiplu);
    if (r && r !== "man") out[r]++;
  }
  return out;
}

const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3, M: 4 } as const;
const bySuit = (a: CardId, b: CardId) => {
  const x = parseCard(a);
  const y = parseCard(b);
  return SUIT_ORDER[x.suit] - SUIT_ORDER[y.suit] || x.rank - y.rank;
};

const take = (pool: CardId[], cards: CardId[]) => cards.forEach((c) => pool.splice(pool.indexOf(c), 1));

// Pulls 3-card pure runs out of `pool`, longest stretches first.
function takeRuns(pool: CardId[]): CardId[][] {
  const out: CardId[][] = [];
  for (;;) {
    let best: CardId[] = [];
    for (const s of SUITS) {
      const mine = pool.filter((c) => !isMan(c) && parseCard(c).suit === s);
      for (const aceHigh of [false, true]) {
        const at = new Map<number, CardId>();
        for (const c of mine) {
          const r = parseCard(c).rank;
          const k = aceHigh && r === 1 ? 14 : r;
          if (!at.has(k)) at.set(k, c);
        }
        let run: CardId[] = [];
        for (let k = aceHigh ? 2 : 1; k <= (aceHigh ? 14 : 13); k++) {
          const c = at.get(k);
          run = c ? [...run, c] : [];
          if (run.length > best.length) best = run;
        }
      }
    }
    if (best.length < 3) return out;
    const three = best.slice(0, 3);
    out.push(three);
    take(pool, three);
  }
}

function takeTriples(pool: CardId[], ok: (t: CardId[]) => unknown): CardId[][] {
  const out: CardId[][] = [];
  for (;;) {
    const found = findTriples(pool, 1, (t) => (ok(t) ? "triplet" : null));
    if (!found) return out;
    out.push(found[0].cards);
    take(pool, found[0].cards);
  }
}

function takePairs(pool: CardId[]): CardId[][] {
  const by = new Map<string, CardId[]>();
  for (const c of pool) if (!isMan(c)) by.set(cardKey(c), [...(by.get(cardKey(c)) ?? []), c]);
  const out: CardId[][] = [];
  for (const list of by.values()) for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]);
  out.forEach((g) => take(pool, g));
  return out;
}

const rest = (pool: CardId[]) => (pool.length ? [pool.sort(bySuit)] : []);

// Run button: tunnelas and pure 3-card sequences first (what you show to see the Tiplu), then the rest.
export function arrangeRuns(hand: CardId[]): CardId[][] {
  const pool = [...hand];
  return [...takeTriples(pool, (t) => openingKind(t) === "tunnela"), ...takeRuns(pool), ...rest(pool)];
}

// Dub button: identical pairs first (the dublee route), then the rest.
export function arrangeDublees(hand: CardId[]): CardId[][] {
  const pool = [...hand];
  return [...takePairs(pool), ...rest(pool)];
}

// Arrange button: one group per suit before seeing; after seeing, every meld it can find including jokers.
export function arrangeHand(hand: CardId[], tiplu: CardId | null): CardId[][] {
  if (!tiplu) {
    const by = new Map<string, CardId[]>();
    for (const c of [...hand].sort(bySuit)) by.set(parseCard(c).suit, [...(by.get(parseCard(c).suit) ?? []), c]);
    return [...by.values()];
  }
  const pool = [...hand];
  const groups = [...takeTriples(pool, (t) => openingKind(t) === "tunnela"), ...takeRuns(pool), ...takeTriples(pool, isTriplet)];
  const naturals = pool.filter((c) => !isWild(c, tiplu));
  const wilds = pool.filter((c) => isWild(c, tiplu));
  for (let i = 0; i < naturals.length && wilds.length; i++)
    for (let j = i + 1; j < naturals.length; j++) {
      const g = [naturals[i], naturals[j], wilds[0]];
      if (!classifyMeld(g, tiplu)) continue;
      groups.push(g);
      take(pool, g);
      wilds.shift();
      naturals.splice(j, 1);
      naturals.splice(i, 1);
      i--;
      break;
    }
  return [...groups, ...rest(pool)];
}

const isMeldGroup = (g: CardId[], tiplu: CardId | null) => (g.length === 3 && !!classifyMeld(g, tiplu)) || isDublee(g);

// Keeps a saved arrangement in step with the real hand: drops cards that left, adds new ones on the right.
export function syncGroups(groups: CardId[][], hand: CardId[], tiplu: CardId | null): CardId[][] {
  const have = new Set(hand);
  const seen = new Set<CardId>();
  const kept = groups.map((g) => g.filter((c) => have.has(c) && !seen.has(c) && (seen.add(c), true))).filter((g) => g.length);
  const fresh = hand.filter((c) => !seen.has(c));
  if (!fresh.length) return kept;
  const last = kept[kept.length - 1];
  if (last && !isMeldGroup(last, tiplu)) kept[kept.length - 1] = [...last, ...fresh];
  else kept.push(fresh);
  return kept;
}

export const sameGroups = (a: CardId[][], b: CardId[][]) =>
  a.length === b.length && a.every((g, i) => g.length === b[i].length && g.every((c, j) => c === b[i][j]));
