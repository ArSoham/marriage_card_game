import { CardId, cardKey, isMan, isWild, parseCard } from "./cards";

export type MeldKind = "tunnela" | "pure" | "dirty" | "triplet" | "dirtyTriplet" | "dublee";

export interface Meld {
  kind: MeldKind;
  cards: CardId[];
  exposed?: boolean;
}

export const MELD_LABEL: Record<MeldKind, string> = {
  tunnela: "Tunnela",
  pure: "Pure sequence",
  dirty: "Sequence with joker",
  triplet: "Trial",
  dirtyTriplet: "Trial with joker",
  dublee: "Dublee",
};

// Longest single run we search for; longer runs can always be split into shorter ones.
export const MAX_RUN = 5;

// Three identical cards; three Man cards also make a (Man card) tunnela.
export function isTunnela(ids: CardId[]): boolean {
  return ids.length === 3 && ids.every((id) => cardKey(id) === cardKey(ids[0]));
}

const sorted = (r: number[]) => [...r].sort((a, b) => a - b);

// Ace may sit low (A-2-3) or high (Q-K-A) but never in the middle (K-A-2).
function consecutive(ranks: number[]): boolean {
  for (const rs of [ranks, ranks.map((r) => (r === 1 ? 14 : r))]) {
    const s = sorted(rs);
    if (s.every((r, i) => i === 0 || r === s[i - 1] + 1)) return true;
  }
  return false;
}

// Natural cards that, with `length - naturals` wild cards, form one run.
function fitsRun(naturals: CardId[], length: number): boolean {
  if (naturals.some(isMan)) return false;
  const cs = naturals.map(parseCard);
  if (!cs.every((c) => c.suit === cs[0].suit)) return false;
  if (new Set(cs.map((c) => c.rank)).size !== cs.length) return false;
  for (const rs of [cs.map((c) => c.rank), cs.map((c) => (c.rank === 1 ? 14 : c.rank))]) {
    const s = sorted(rs);
    if (s[s.length - 1] - s[0] + 1 <= length) return true;
  }
  return false;
}

export function isPureSequence(ids: CardId[]): boolean {
  if (ids.length < 3 || ids.some(isMan)) return false;
  const cs = ids.map(parseCard);
  return cs.every((c) => c.suit === cs[0].suit) && consecutive(cs.map((c) => c.rank));
}

export function isTriplet(ids: CardId[]): boolean {
  if (ids.length !== 3 || ids.some(isMan)) return false;
  const cs = ids.map(parseCard);
  return cs.every((c) => c.rank === cs[0].rank) && new Set(cs.map((c) => c.suit)).size === 3;
}

export function classifyNatural(ids: CardId[]): MeldKind | null {
  if (isTunnela(ids)) return "tunnela";
  if (isPureSequence(ids)) return "pure";
  if (isTriplet(ids)) return "triplet";
  return null;
}

// Any valid meld; wild cards only help once the Tiplu is known. At least two natural cards are required.
export function classifyMeld(ids: CardId[], tiplu: CardId | null): MeldKind | null {
  const natural = classifyNatural(ids);
  if (natural || !tiplu || ids.length < 3) return natural;
  const wildIdx = ids.map((id, i) => (isWild(id, tiplu) ? i : -1)).filter((i) => i >= 0);
  // Each wild card may stand in for something or play as itself: try every choice.
  for (let mask = 1; mask < 1 << wildIdx.length; mask++) {
    const used = new Set(wildIdx.filter((_, b) => mask & (1 << b)));
    if (ids.length - used.size < 2) continue;
    const naturals = ids.filter((_, i) => !used.has(i));
    if (fitsRun(naturals, ids.length)) return "dirty";
    if (ids.length === 3 && naturals.length === 2 && !naturals.some(isMan)) {
      const [a, b] = naturals.map(parseCard);
      if (a.rank === b.rank && a.suit !== b.suit) return "dirtyTriplet";
    }
  }
  return null;
}

export function isDublee(ids: CardId[]): boolean {
  return ids.length === 2 && !ids.some(isMan) && cardKey(ids[0]) === cardKey(ids[1]);
}

// Splits cards into groups of three that all satisfy `ok`; null if impossible.
export function partitionTriples(cards: CardId[], ok: (triple: CardId[]) => MeldKind | null): Meld[] | null {
  if (cards.length % 3 !== 0) return null;
  if (cards.length === 0) return [];
  const [first, ...rest] = cards;
  for (let i = 0; i < rest.length; i++) {
    for (let j = i + 1; j < rest.length; j++) {
      const triple = [first, rest[i], rest[j]];
      const kind = ok(triple);
      if (!kind) continue;
      const sub = partitionTriples(
        rest.filter((_, k) => k !== i && k !== j),
        ok,
      );
      if (sub) return [{ kind, cards: triple }, ...sub];
    }
  }
  return null;
}

// Splits all cards into melds of 3..MAX_RUN cards (runs may be longer than three). Memo is shareable across calls on the same card list.
export function partitionMelds(
  all: CardId[],
  mask: number,
  tiplu: CardId | null,
  memo: Map<number, Meld[] | null> = new Map(),
): Meld[] | null {
  if (mask === 0) return [];
  if (memo.has(mask)) return memo.get(mask)!;
  const idx: number[] = [];
  for (let i = 0; i < all.length; i++) if (mask & (1 << i)) idx.push(i);
  let result: Meld[] | null = null;
  if (idx.length >= 3) {
    const [first, ...rest] = idx;
    const pick = (start: number, chosen: number[]): boolean => {
      if (chosen.length >= 2) {
        const group = [first, ...chosen];
        const cards = group.map((i) => all[i]);
        const kind = classifyMeld(cards, tiplu);
        if (kind) {
          const left = group.reduce((m, i) => m & ~(1 << i), mask);
          const sub = partitionMelds(all, left, tiplu, memo);
          if (sub) {
            result = [{ kind, cards }, ...sub];
            return true;
          }
        }
      }
      if (chosen.length + 1 >= MAX_RUN) return false;
      for (let k = start; k < rest.length; k++) if (pick(k + 1, [...chosen, rest[k]])) return true;
      return false;
    };
    pick(0, []);
  }
  memo.set(mask, result);
  return result;
}

// Finds `count` disjoint triples within a larger hand (used to auto-detect a show).
export function findTriples(cards: CardId[], count: number, ok: (triple: CardId[]) => MeldKind | null): Meld[] | null {
  if (count === 0) return [];
  const triples: Meld[] = [];
  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++)
      for (let k = j + 1; k < cards.length; k++) {
        const t = [cards[i], cards[j], cards[k]];
        const kind = ok(t);
        if (kind) triples.push({ kind, cards: t });
      }
  const pick = (start: number, used: Set<CardId>, acc: Meld[]): Meld[] | null => {
    if (acc.length === count) return acc;
    for (let i = start; i < triples.length; i++) {
      const t = triples[i];
      if (t.cards.some((c) => used.has(c))) continue;
      const next = new Set(used);
      t.cards.forEach((c) => next.add(c));
      const r = pick(i + 1, next, [...acc, t]);
      if (r) return r;
    }
    return null;
  };
  return pick(0, new Set(), []);
}

// Jokers (Man cards) can never complete a dublee.
export function findDublees(cards: CardId[], count: number): Meld[] | null {
  const groups = new Map<string, CardId[]>();
  for (const c of cards) if (!isMan(c)) groups.set(cardKey(c), [...(groups.get(cardKey(c)) ?? []), c]);
  const out: Meld[] = [];
  for (const g of groups.values())
    for (let i = 0; i + 1 < g.length && out.length < count; i += 2) out.push({ kind: "dublee", cards: [g[i], g[i + 1]] });
  return out.length >= count ? out : null;
}

export function partitionDublees(cards: CardId[]): Meld[] | null {
  if (cards.length % 2 !== 0) return null;
  const found = findDublees(cards, cards.length / 2);
  return found && found.length === cards.length / 2 ? found : null;
}

export const openingKind = (t: CardId[]): MeldKind | null => {
  const k = classifyNatural(t);
  return k === "tunnela" || k === "pure" ? k : null;
};
