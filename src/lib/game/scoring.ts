import { CardId, maalRole } from "./cards";
import type { Meld } from "./melds";
import type { GameMode, Scoring, SeenBy, TunnelaPoints } from "./types";

export interface MaalCount {
  points: number; // wildcard points, including Maal tunnelas (mode rules apply to these)
  tunnelaPoints: number; // ordinary tunnelas: always counted
  lines: string[];
  marriages: number;
}

const byCount = (table: number[], n: number) => (n <= 0 ? 0 : table[Math.min(n, table.length) - 1]);

const TUNNELA_NAME: Record<keyof TunnelaPoints, string> = {
  normal: "Tunnela",
  joker: "Joker tunnela",
  poplu: "Poplu tunnela",
  jhiplu: "Jhiplu tunnela",
  alter: "Alter tunnela",
  man: "Man card tunnela",
};

export function tunnelaType(m: Meld, tiplu: CardId | null): keyof TunnelaPoints {
  const r = maalRole(m.cards[0], tiplu);
  return r === "joker" || r === "poplu" || r === "jhiplu" || r === "alter" || r === "man" ? r : "normal";
}

// Counts a player's Maal. Tunnelas in `tunnelas` (shown on the table) score as tunnelas instead of single cards.
export function countMaal(cards: CardId[], tiplu: CardId | null, s: Scoring, tunnelas: Meld[] = []): MaalCount {
  const lines: string[] = [];
  let points = 0;
  let tunnelaPoints = 0;
  const inTunnela = new Set<CardId>();
  for (const t of tunnelas) {
    const type = tunnelaType(t, tiplu);
    const v = s.tunnela[type];
    if (type === "normal") tunnelaPoints += v;
    else {
      points += v;
      t.cards.forEach((c) => inTunnela.add(c));
    }
    if (v) lines.push(`${TUNNELA_NAME[type]} +${v}`);
  }
  const n = { tiplu: 0, poplu: 0, jhiplu: 0, alter: 0, man: 0 };
  for (const c of cards) {
    if (inTunnela.has(c)) continue;
    const r = maalRole(c, tiplu);
    if (r && r !== "joker") n[r]++;
  }
  const marriages = Math.min(n.tiplu, n.poplu, n.jhiplu, 2);
  if (marriages) {
    const v = s.marriage[marriages - 1];
    points += v;
    lines.push(`${marriages === 2 ? "Two marriages" : "Marriage"} +${v}`);
  }
  for (const [name, count, table] of [
    ["Tiplu", n.tiplu - marriages, s.tiplu],
    ["Poplu", n.poplu - marriages, s.popluJhiplu],
    ["Jhiplu", n.jhiplu - marriages, s.popluJhiplu],
    ["Alter", n.alter, s.alter],
    ["Man", n.man, s.man],
  ] as const) {
    const v = byCount(table as unknown as number[], count);
    if (v) {
      points += v;
      lines.push(`${count}× ${name} +${v}`);
    }
  }
  return { points, tunnelaPoints, lines, marriages };
}

export interface SettleInput {
  playerId: string;
  seen: SeenBy;
  rawMaal: number;
  tunnelaPoints: number;
}

export interface SettleOutput {
  playerId: string;
  maal: number;
  delta: number;
  notes: string[];
}

// Everyone settles point differences pairwise, then each opponent pays the winner.
export function settle(
  players: SettleInput[],
  winnerId: string | null,
  mode: GameMode,
  s: Scoring,
  byDublees: boolean,
): SettleOutput[] {
  const kidnapped = players
    .filter((p) => !p.seen && p.playerId !== winnerId)
    .reduce((sum, p) => sum + p.rawMaal, 0);
  const pts = players.map((p) => {
    const notes: string[] = [];
    let maal = p.rawMaal;
    if (!p.seen && mode !== "standard" && p.playerId !== winnerId) {
      if (maal) notes.push(mode === "murder" ? "Murdered: maal not counted" : "Kidnapped: maal goes to winner");
      maal = 0;
    }
    if (mode === "kidnap" && p.playerId === winnerId && kidnapped) {
      maal += kidnapped;
      notes.push(`Kidnapped ${kidnapped} maal`);
    }
    return { p, maal, total: maal + p.tunnelaPoints, notes };
  });
  if (!winnerId) return pts.map(({ p, maal }) => ({ playerId: p.playerId, maal, delta: 0, notes: ["No winner"] }));
  const sum = pts.reduce((a, x) => a + x.total, 0);
  const n = players.length;
  return pts.map(({ p, maal, total, notes }) => {
    let delta = n * total - sum;
    if (p.playerId === winnerId) {
      for (const o of players) {
        if (o.playerId === winnerId) continue;
        delta += (o.seen ? s.outSeen : s.outUnseen) + (byDublees ? s.dubleeBonus : 0);
      }
    } else {
      delta -= (p.seen ? s.outSeen : s.outUnseen) + (byDublees ? s.dubleeBonus : 0);
    }
    return { playerId: p.playerId, maal, delta, notes };
  });
}
