import { CardId, cardKey, isMan, isWild, maalRole, parseCard, SUITS } from "./cards";
import { classifyMeld, findTriples, isDublee, isPureSequence, isTriplet, isTunnela, openingKind } from "./melds";

export type GroupTone = "good" | "show" | "near" | "bad" | "loose";

export interface GroupInfo {
  tone: GroupTone;
  label: string;
  reason?: string;
}

// Every distinct card, used to test whether a 2-card group can still become a meld.
const ANY_CARD: CardId[] = [...SUITS.flatMap((s) => Array.from({ length: 13 }, (_, r) => `${s}-${r + 1}-9`)), "M-0-9"];

// Names a group of cards the player arranged, or says why it is not a combination yet.
export function describeGroup(cards: CardId[], tiplu: CardId | null): GroupInfo | null {
  const n = cards.length;
  if (n < 2) return null;
  if (n >= 7) return { tone: "loose", label: "Unsorted" };
  if (n === 2) {
    if (isDublee(cards)) return { tone: "good", label: "Dublee" };
    if (ANY_CARD.some((x) => classifyMeld([...cards, x], tiplu))) return { tone: "near", label: "Needs 1 more" };
    return { tone: "bad", label: "No match", reason: whyNot(cards, tiplu) };
  }
  if (isTunnela(cards)) return { tone: "show", label: isMan(cards[0]) ? "Man tunnela" : "Tunnela" };
  if (isPureSequence(cards)) return { tone: "show", label: "Pure sequence" };
  if (isTriplet(cards)) return { tone: "good", label: "Trial" };
  const kind = classifyMeld(cards, tiplu);
  if (kind === "dirty") return { tone: "good", label: "Sequence + joker" };
  if (kind === "dirtyTriplet") return { tone: "good", label: "Trial + joker" };
  return { tone: "bad", label: "Invalid", reason: whyNot(cards, tiplu) };
}

function whyNot(cards: CardId[], tiplu: CardId | null): string {
  const naturals = cards.filter((c) => !isMan(c));
  if (naturals.length < cards.length && !tiplu) return "Man cards are wild only after you see the Maal";
  const cs = naturals.map(parseCard);
  const sameRank = cs.every((c) => c.rank === cs[0].rank);
  const sameSuit = cs.every((c) => c.suit === cs[0].suit);
  if (cards.length === 2) return sameSuit ? "Too far apart for a sequence" : "Different suits and ranks";
  if (sameRank) {
    if (cards.length > 3) return "A trial has exactly 3 cards";
    return "A trial needs 3 different suits";
  }
  if (!sameSuit) {
    if (tiplu || cards.some((c) => isWild(c, tiplu))) return "Sequence cards must share a suit (or be jokers)";
    return "Sequence cards must share a suit";
  }
  const ranks = new Set(cs.map((c) => c.rank));
  if (ranks.size < cs.length) return "Same card twice in a sequence";
  if (ranks.has(1) && ranks.has(13) && ranks.has(2)) return "Ace can't sit in the middle (K-A-2)";
  return tiplu ? "Ranks have gaps your jokers can't fill" : "Ranks are not in a row";
}

export type MaalCounts = Record<"tiplu" | "poplu" | "jhiplu" | "alter" | "joker" | "man", number>;

// How many of each special card a player holds; jokers are known only after seeing, Man cards always.
export function maalCounts(cards: CardId[], tiplu: CardId | null): MaalCounts {
  const out: MaalCounts = { tiplu: 0, poplu: 0, jhiplu: 0, alter: 0, joker: 0, man: 0 };
  for (const c of cards) {
    if (isMan(c)) out.man++;
    else {
      const r = maalRole(c, tiplu);
      if (r) out[r]++;
    }
  }
  return out;
}

const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3, M: 4 } as const;
const bySuit = (a: CardId, b: CardId) => {
  const x = parseCard(a);
  const y = parseCard(b);
  return SUIT_ORDER[x.suit] - SUIT_ORDER[y.suit] || x.rank - y.rank;
};

// Pulls the longest same-suit runs out of `pool` (one copy per rank), splitting very long runs into a 3 and the rest.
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
          if (c) run.push(c);
          else run = [];
          if (run.length > best.length) best = [...run];
        }
      }
    }
    if (best.length < 3) return out;
    const parts = best.length >= 6 ? [best.slice(0, 3), best.slice(3)] : [best];
    for (const p of parts) {
      out.push(p);
      for (const c of p) pool.splice(pool.indexOf(c), 1);
    }
  }
}

function takeTriples(pool: CardId[], ok: (t: CardId[]) => unknown): CardId[][] {
  const out: CardId[][] = [];
  for (;;) {
    const found = findTriples(pool, 1, (t) => (ok(t) ? "triplet" : null));
    if (!found) return out;
    out.push(found[0].cards);
    for (const c of found[0].cards) pool.splice(pool.indexOf(c), 1);
  }
}

// Arranges a hand into combinations: tunnelas, pure runs, trials, joker melds, dublees, then the rest.
export function autoArrange(hand: CardId[], tiplu: CardId | null): CardId[][] {
  const pool = [...hand];
  const groups: CardId[][] = [];
  groups.push(...takeTriples(pool, (t) => openingKind(t) === "tunnela"));
  groups.push(...takeRuns(pool));
  groups.push(...takeTriples(pool, isTriplet));
  if (tiplu) {
    const naturals = pool.filter((c) => !isWild(c, tiplu));
    const wilds = pool.filter((c) => isWild(c, tiplu));
    // Pair up natural cards that one joker completes.
    for (let i = 0; i < naturals.length && wilds.length; i++)
      for (let j = i + 1; j < naturals.length; j++) {
        const w = wilds[0];
        if (classifyMeld([naturals[i], naturals[j], w], tiplu)) {
          const g = [naturals[i], naturals[j], w].sort(bySuit);
          groups.push(g);
          wilds.shift();
          for (const c of g) pool.splice(pool.indexOf(c), 1);
          naturals.splice(j, 1);
          naturals.splice(i, 1);
          i--;
          break;
        }
      }
  }
  const pairs = new Map<string, CardId[]>();
  for (const c of pool) if (!isMan(c)) pairs.set(cardKey(c), [...(pairs.get(cardKey(c)) ?? []), c]);
  for (const list of pairs.values())
    for (let i = 0; i + 1 < list.length; i += 2) {
      groups.push([list[i], list[i + 1]]);
      pool.splice(pool.indexOf(list[i]), 1);
      pool.splice(pool.indexOf(list[i + 1]), 1);
    }
  if (pool.length) groups.push(pool.sort(bySuit));
  return groups;
}

// Keeps a saved arrangement in step with the real hand: drops cards that left, adds new ones on the right.
export function syncGroups(groups: CardId[][], hand: CardId[], tiplu: CardId | null): CardId[][] {
  const have = new Set(hand);
  const seen = new Set<CardId>();
  const kept = groups
    .map((g) => g.filter((c) => have.has(c) && !seen.has(c) && (seen.add(c), true)))
    .filter((g) => g.length);
  const fresh = hand.filter((c) => !seen.has(c));
  if (!fresh.length) return kept;
  const last = kept[kept.length - 1];
  const lastInfo = last ? describeGroup(last, tiplu) : null;
  if (last && (!lastInfo || lastInfo.tone === "loose" || lastInfo.tone === "bad")) kept[kept.length - 1] = [...last, ...fresh];
  else kept.push(fresh);
  return kept;
}

export const sameGroups = (a: CardId[][], b: CardId[][]) =>
  a.length === b.length && a.every((g, i) => g.length === b[i].length && g.every((c, j) => c === b[i][j]));
