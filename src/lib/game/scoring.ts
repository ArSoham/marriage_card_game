import { CardId, maalRole } from "./cards";
import type { Meld } from "./melds";
import type { GameMode, Scoring, SeenBy, TunnelaPoints } from "./types";

export interface MaalCount {
  points: number; // maal cards plus tunnelas of maal
  tunnelaPoints: number; // tunnelas of ordinary cards and jokers
  lines: string[];
  marriages: number;
}

const byCount = (table: number[], n: number) => (n <= 0 ? 0 : table[Math.min(n, table.length) - 1] ?? 0);

const TUNNELA_NAME: Record<keyof TunnelaPoints, string> = {
  normal: "Tunnela",
  joker: "Joker tunnela",
  tiplu: "Tiplu tunnela",
  poplu: "Poplu tunnela",
  jhiplu: "Jhiplu tunnela",
};

export function tunnelaType(m: Meld, tiplu: CardId | null): keyof TunnelaPoints {
  const r = maalRole(m.cards[0], tiplu);
  return r === "joker" || r === "tiplu" || r === "poplu" || r === "jhiplu" ? r : "normal";
}

export function tunnelaValue(m: Meld, tiplu: CardId | null, s: Scoring): number {
  return s.tunnela[tunnelaType(m, tiplu)] ?? s.tunnela.normal ?? 0;
}

// Counts a player's maal. `tunnelas` are the tunnelas exposed at the start; each card scores only once.
export function countMaal(cards: CardId[], tiplu: CardId | null, s: Scoring, tunnelas: Meld[] = []): MaalCount {
  const lines: string[] = [];
  let points = 0;
  let tunnelaPoints = 0;
  const inTunnela = new Set<CardId>();
  for (const t of tunnelas) {
    const type = tunnelaType(t, tiplu);
    const v = tunnelaValue(t, tiplu, s);
    if (type === "normal" || type === "joker") tunnelaPoints += v;
    else points += v;
    t.cards.forEach((c) => inTunnela.add(c));
    if (v) lines.push(`${TUNNELA_NAME[type]} +${v}`);
  }
  const n = { tiplu: 0, poplu: 0, jhiplu: 0 };
  for (const c of cards) {
    if (inTunnela.has(c)) continue;
    const r = maalRole(c, tiplu);
    if (r === "tiplu" || r === "poplu" || r === "jhiplu") n[r]++;
  }
  const marriages = Math.min(n.tiplu, n.poplu, n.jhiplu, 2);
  if (marriages) {
    const v = s.marriage[marriages - 1] ?? 0;
    points += v;
    lines.push(`${marriages === 2 ? "Two marriages" : "Marriage"} +${v}`);
  }
  for (const [name, count, table] of [
    ["Tiplu", n.tiplu - marriages, s.tiplu],
    ["Poplu", n.poplu - marriages, s.popluJhiplu],
    ["Jhiplu", n.jhiplu - marriages, s.popluJhiplu],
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

// Only seen players score maal and tunnelas. Everyone settles maal differences pairwise, then pays the winner.
export function settle(players: SettleInput[], winnerId: string | null, mode: GameMode, s: Scoring, byDublees: boolean): SettleOutput[] {
  const unseenMaal = (p: SettleInput) => !p.seen && p.playerId !== winnerId;
  const kidnapped = players.filter(unseenMaal).reduce((sum, p) => sum + p.rawMaal + p.tunnelaPoints, 0);
  const pts = players.map((p) => {
    const notes: string[] = [];
    let maal = p.rawMaal;
    let tunnela = p.tunnelaPoints;
    if (!p.seen) {
      if (maal + tunnela) notes.push(mode === "kidnap" && p.playerId !== winnerId ? "Unseen: maal kidnapped by the winner" : "Unseen: maal does not count");
      maal = 0;
      tunnela = 0;
    }
    if (mode === "kidnap" && p.playerId === winnerId && kidnapped) {
      maal += kidnapped;
      notes.push(`Kidnapped ${kidnapped} maal`);
    }
    return { p, maal, total: maal + tunnela, notes };
  });
  if (!winnerId) return pts.map(({ p, maal }) => ({ playerId: p.playerId, maal, delta: 0, notes: ["No winner"] }));
  const sum = pts.reduce((a, x) => a + x.total, 0);
  const n = players.length;
  return pts.map(({ p, maal, total, notes }) => {
    let delta = n * total - sum;
    if (p.playerId === winnerId) {
      for (const o of players) if (o.playerId !== winnerId) delta += (o.seen ? s.outSeen : s.outUnseen) + (byDublees ? s.dubleeBonus : 0);
    } else delta -= (p.seen ? s.outSeen : s.outUnseen) + (byDublees ? s.dubleeBonus : 0);
    return { playerId: p.playerId, maal, delta, notes };
  });
}
