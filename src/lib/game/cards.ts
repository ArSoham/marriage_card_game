export type Suit = "S" | "H" | "D" | "C" | "M";
export const SUITS: Exclude<Suit, "M">[] = ["S", "H", "D", "C"];

// Card ids look like "H-12-2": suit, rank (1 = Ace, 13 = King), deck copy (0..2).
// Printed jokers ("Man" cards) are "M-0-<copy>".
export type CardId = string;

export interface Card {
  id: CardId;
  suit: Suit;
  rank: number;
}

export function parseCard(id: CardId): Card {
  const [suit, rank] = id.split("-");
  return { id, suit: suit as Suit, rank: Number(rank) };
}

export const isMan = (id: CardId) => id.startsWith("M-");

export function cardKey(id: CardId): string {
  const c = parseCard(id);
  return `${c.suit}-${c.rank}`;
}

export function newShoe(decks = 3, manCards = true): CardId[] {
  const out: CardId[] = [];
  for (let copy = 0; copy < decks; copy++) {
    for (const s of SUITS) for (let r = 1; r <= 13; r++) out.push(`${s}-${r}-${copy}`);
    if (manCards) out.push(`M-0-${copy}`);
  }
  return out;
}

export function shuffle<T>(arr: T[], rand: () => number = secureRandom): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function secureRandom(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

export const RANK_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const SUIT_SYMBOL: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣", M: "🃏" };
export const isRed = (s: Suit) => s === "H" || s === "D";

export function cardLabel(id: CardId): string {
  if (isMan(id)) return "Man 🃏";
  const c = parseCard(id);
  return `${RANK_LABEL[c.rank]}${SUIT_SYMBOL[c.suit]}`;
}

const up = (r: number) => (r % 13) + 1;
const down = (r: number) => ((r + 11) % 13) + 1;

// tiplu/poplu/jhiplu/alter/man score as Maal; "joker" (same rank, other colour) is wild but scores nothing.
export type MaalRole = "tiplu" | "poplu" | "jhiplu" | "alter" | "man" | "joker" | null;

export function maalRole(id: CardId, tiplu: CardId | null): MaalRole {
  if (!tiplu) return null;
  if (isMan(id)) return "man";
  const c = parseCard(id);
  const t = parseCard(tiplu);
  if (c.suit === t.suit) {
    if (c.rank === t.rank) return "tiplu";
    if (c.rank === up(t.rank)) return "poplu";
    if (c.rank === down(t.rank)) return "jhiplu";
    return null;
  }
  if (c.rank === t.rank) return isRed(c.suit) === isRed(t.suit) ? "alter" : "joker";
  return null;
}

export function isWild(id: CardId, tiplu: CardId | null): boolean {
  return maalRole(id, tiplu) !== null;
}
