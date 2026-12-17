import { CardId, cardKey, isMan, SUITS } from "./cards";
import { classifyMeld, MAX_RUN } from "./melds";
import type { SeenBy } from "./types";

// Every distinct card a player could still draw, used to test whether two cards can become a meld.
const ANY_CARD: CardId[] = [...SUITS.flatMap((s) => Array.from({ length: 13 }, (_, r) => `${s}-${r + 1}-9`)), "M-0-9"];

/**
 * How many more cards a seen player needs before they can finish: the fewest cards to swap in so that
 * `target` cards of the hand form melds (a dublee player only needs one more dublee). Null before seeing.
 */
export function cardsToWin(hand: CardId[], tiplu: CardId | null, seen: SeenBy, target = hand.length): number | null {
  if (!seen || !tiplu) return null;
  if (seen === "dublees") {
    const keys = hand.filter((c) => !isMan(c)).map(cardKey);
    return new Set(keys).size < keys.length ? 0 : 1;
  }
  const n = hand.length;
  if (n > 16 || target <= 0) return 0;

  // Groups of hand cards with the number of cards still missing to make them a meld.
  const groups: { mask: number; size: number; cost: number }[][] = Array.from({ length: n }, () => []);
  const add = (idx: number[], cost: number) => groups[idx[0]].push({ mask: idx.reduce((m, i) => m | (1 << i), 0), size: idx.length, cost });
  for (let i = 0; i < n; i++) {
    add([i], 2);
    for (let j = i + 1; j < n; j++) if (ANY_CARD.some((x) => classifyMeld([hand[i], hand[j], x], tiplu))) add([i, j], 1);
  }
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length >= 3 && classifyMeld(chosen.map((i) => hand[i]), tiplu)) add(chosen, 0);
    if (chosen.length >= MAX_RUN) return;
    for (let k = start; k < n; k++) pick(k + 1, [...chosen, k]);
  };
  for (let i = 0; i < n; i++) pick(i + 1, [i]);

  // Lowest card first: leave it out (it gets discarded) or put it in one of its groups.
  const memo = new Map<number, number>();
  const best = (mask: number, slots: number): number => {
    if (mask === 0) return slots;
    const key = mask * 32 + slots;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const i = 31 - Math.clz32(mask & -mask);
    let out = best(mask & ~(1 << i), slots);
    for (const g of groups[i]) {
      if ((g.mask & mask) !== g.mask || g.size + g.cost > slots) continue;
      out = Math.min(out, g.cost + best(mask & ~g.mask, slots - g.size - g.cost));
    }
    memo.set(key, out);
    return out;
  };
  return best((1 << n) - 1, Math.min(target, 31));
}
