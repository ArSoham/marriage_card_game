import { CardId, cardKey, cardLabel, isMan, isWild, newShoe, shuffle } from "./cards";
import {
  Meld,
  findDublees,
  findTriples,
  openingKind,
  partitionDublees,
  partitionMelds,
  partitionTriples,
} from "./melds";
import { countMaal, settle } from "./scoring";
import {
  DEFAULT_SETTINGS,
  Game,
  GameEvent,
  GameMode,
  Move,
  PlayerGame,
  RoomState,
  Scoring,
  Seat,
  Settings,
  withDefaults,
} from "./types";

export const MAX_PLAYERS = 5;
export const MIN_PLAYERS = 2;
export const HAND_SIZE = 21;

export class GameError extends Error {}

const fail = (msg: string): never => {
  throw new GameError(msg);
};

export type Action =
  | { type: "ready"; ready: boolean }
  | { type: "settings"; settings: Settings }
  | { type: "start" }
  | { type: "leave" }
  | { type: "kick"; playerId: string }
  | { type: "expose"; cards?: CardId[] }
  | { type: "drawStock" }
  | { type: "drawDiscard" }
  | { type: "discard"; card: CardId }
  | { type: "show"; cards?: CardId[] }
  | { type: "pickTiplu"; index: number }
  | { type: "finish"; discard?: CardId }
  | { type: "autoPlay" }
  | { type: "nextRound" }
  | { type: "toLobby" }
  | { type: "endSession" }
  | { type: "chat"; text: string };

export interface ActionContext {
  offline: Set<string>; // player ids whose connection has gone quiet
  rand?: () => number;
  now?: number;
}

export function newRoom(code: string, host: Seat): RoomState {
  return {
    code,
    hostId: host.playerId,
    status: "lobby",
    seats: [{ ...host, ready: true }],
    settings: structuredClone(DEFAULT_SETTINGS),
    scores: { [host.playerId]: 0 },
    round: 0,
    dealer: -1,
    game: null,
    result: null,
    log: [`${host.nickname} created the room`],
    actionIds: [],
  };
}

export function joinRoom(state: RoomState, seat: Seat): RoomState {
  const s = structuredClone(state);
  const existing = s.seats.find((x) => x.playerId === seat.playerId);
  if (existing) {
    if (s.status === "lobby") {
      existing.nickname = seat.nickname;
      existing.avatar = seat.avatar;
    }
    return s;
  }
  if (s.status !== "lobby") fail("A round is already running in this room. Wait for it to finish.");
  if (s.seats.length >= MAX_PLAYERS) fail("This table is full (5 players max).");
  s.seats.push({ ...seat, ready: false });
  s.scores[seat.playerId] ??= 0;
  pushLog(s, `${seat.nickname} joined`);
  return s;
}

function pushLog(s: RoomState, line: string) {
  s.log = [...s.log, line].slice(-80);
}

function pushMove(s: RoomState, seat: number, type: Move["type"], card?: CardId, count?: number) {
  const moves = s.moves ?? [];
  const m: Move = { id: (moves[moves.length - 1]?.id ?? 0) + 1, playerId: s.seats[seat]?.playerId ?? "", type };
  if (card) m.card = card;
  if (count) m.count = count;
  s.moves = [...moves, m].slice(-60);
}

const nameOf = (s: RoomState, i: number) => s.seats[i]?.nickname ?? "?";

function setEvent(g: Game, seat: number, type: GameEvent["type"], card?: CardId) {
  g.event = { seq: g.event.seq + 1, seat, type, card };
}

function deal(s: RoomState, rand?: () => number) {
  const n = s.seats.length;
  const stock = shuffle(newShoe(3, false), rand);
  const players: PlayerGame[] = s.seats.map((seat) => ({
    playerId: seat.playerId,
    hand: stock.splice(stock.length - HAND_SIZE, HAND_SIZE),
    shown: [],
    seen: null,
    hasDrawn: false,
    pickedFromDiscard: null,
  }));
  const discard = [stock.pop()!];
  s.dealer = (s.dealer + 1) % n;
  s.round += 1;
  s.status = "playing";
  s.result = null;
  s.game = {
    players,
    stock,
    discard,
    tiplu: null,
    turn: (s.dealer + 1) % n,
    phase: "draw",
    event: { seq: (s.game?.event.seq ?? 0) + 1, seat: s.dealer, type: "deal" },
  };
  pushLog(s, `Round ${s.round} dealt by ${nameOf(s, s.dealer)}`);
  s.moves = [];
  pushMove(s, s.dealer, "deal");
}

function validSettings(input: Settings): Settings {
  const modes: GameMode[] = ["standard", "murder", "kidnap"];
  if (!input || !modes.includes(input.mode)) fail("Unknown game mode");
  const num = (v: unknown) => {
    const x = Number(v);
    if (!Number.isFinite(x) || x < 0 || x > 1000) fail("Scoring values must be between 0 and 1000");
    return Math.round(x);
  };
  const d = DEFAULT_SETTINGS.scoring;
  const sc = { ...d, ...input.scoring };
  const tn = { ...d.tunnela, ...sc.tunnela };
  const scoring: Scoring = {
    tiplu: [num(sc.tiplu?.[0]), num(sc.tiplu?.[1])],
    popluJhiplu: [num(sc.popluJhiplu?.[0]), num(sc.popluJhiplu?.[1]), num(sc.popluJhiplu?.[2])],
    marriage: [num(sc.marriage?.[0]), num(sc.marriage?.[1])],
    tunnela: { normal: num(tn.normal), joker: num(tn.joker), tiplu: num(tn.tiplu), poplu: num(tn.poplu), jhiplu: num(tn.jhiplu) },
    outSeen: num(sc.outSeen),
    outUnseen: num(sc.outUnseen),
    dubleeBonus: num(sc.dubleeBonus),
  };
  // Unseen maal never counts under the rules, so Murder plays the same as Standard.
  // Only Murder for now: unseen players' maal never counts.
  return { mode: "murder", manCards: false, scoring };
}

function removeCards(hand: CardId[], cards: CardId[]): CardId[] {
  const left = hand.slice();
  for (const c of cards) {
    const i = left.indexOf(c);
    if (i < 0) fail("That card is not in your hand");
    left.splice(i, 1);
  }
  return left;
}

function uniqueCards(cards: unknown): CardId[] {
  if (!Array.isArray(cards) || cards.some((c) => typeof c !== "string")) fail("Bad card list");
  const list = cards as CardId[];
  if (new Set(list).size !== list.length) fail("Duplicate cards in selection");
  return list;
}

function refillStock(s: RoomState, g: Game, rand?: () => number): boolean {
  if (g.stock.length) return true;
  if (g.discard.length <= 1) return false;
  const top = g.discard.pop()!;
  g.stock = shuffle(g.discard, rand);
  g.discard = [top];
  pushLog(s, "Stock ran out: discard pile reshuffled");
  return true;
}

function endRound(s: RoomState, winnerIdx: number | null, byDublees: boolean, finalMelds?: Meld[]) {
  const g = s.game!;
  const sc = s.settings.scoring;
  const counted = g.players.map((p) => {
    const all = [...p.hand, ...p.shown.flatMap((m) => m.cards)];
    const maal = countMaal(all, g.tiplu, sc, exposedTunnelas(p));
    return { p, maal, tunnelaPoints: maal.tunnelaPoints };
  });
  const winnerId = winnerIdx === null ? null : g.players[winnerIdx].playerId;
  const settled = settle(
    counted.map((c) => ({ playerId: c.p.playerId, seen: c.p.seen, rawMaal: c.maal.points, tunnelaPoints: c.tunnelaPoints })),
    winnerId,
    s.settings.mode,
    sc,
    byDublees,
  );
  s.result = {
    round: s.round,
    winnerId,
    byDublees,
    tiplu: g.tiplu,
    mode: s.settings.mode,
    players: counted.map((c, i) => {
      const st = settled[i];
      s.scores[c.p.playerId] = (s.scores[c.p.playerId] ?? 0) + st.delta;
      const seat = s.seats[i];
      return {
        playerId: c.p.playerId,
        nickname: seat.nickname,
        avatar: seat.avatar,
        seen: c.p.seen,
        maal: st.maal,
        rawMaal: c.maal.points,
        tunnelaPoints: c.tunnelaPoints,
        delta: st.delta,
        total: s.scores[c.p.playerId],
        hand: c.p.hand,
        shown: c.p.shown,
        finalMelds: i === winnerIdx ? finalMelds : undefined,
        breakdown: [
          ...c.maal.lines,
          ...st.notes,
        ],
      };
    }),
  };
  s.history = [
    ...(s.history ?? []),
    {
      round: s.round,
      winnerId,
      deltas: Object.fromEntries(s.result.players.map((p) => [p.playerId, p.delta])),
      maal: Object.fromEntries(s.result.players.map((p) => [p.playerId, p.maal + p.tunnelaPoints])),
    },
  ].slice(-50);
  s.status = "roundEnd";
  for (const seat of s.seats) seat.ready = seat.playerId === s.hostId;
}

export function applyAction(state: RoomState, playerId: string, action: Action, ctx: ActionContext): RoomState {
  const s = structuredClone(state);
  s.settings = withDefaults(s.settings);
  const seatIdx = s.seats.findIndex((x) => x.playerId === playerId);
  if (seatIdx < 0) fail("You are not seated at this table");
  const me = s.seats[seatIdx];
  const isHost = s.hostId === playerId;
  const hostOnly = () => !isHost && fail("Only the host can do that");

  switch (action.type) {
    case "chat": {
      const text = String(action.text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
      if (!text) fail("Write a message first");
      const now = ctx.now ?? Date.now();
      const chat = s.chat ?? [];
      const last = [...chat].reverse().find((m) => m.playerId === playerId);
      if (last && now - last.at < 1000) fail("Slow down a little");
      s.chat = [...chat, { id: (chat[chat.length - 1]?.id ?? 0) + 1, playerId, text, at: now }].slice(-40);
      return s;
    }
    case "ready": {
      if (s.status === "playing") fail("Round in progress");
      me.ready = !!action.ready;
      return s;
    }
    case "settings": {
      hostOnly();
      if (s.status === "playing") fail("Change settings between rounds");
      s.settings = validSettings(action.settings);
      pushLog(s, `Mode set to ${s.settings.mode}`);
      return s;
    }
    case "start":
    case "nextRound": {
      hostOnly();
      if (s.status === "playing") fail("Round already running");
      if (s.seats.length < MIN_PLAYERS) fail("Need at least 2 players");
      deal(s, ctx.rand);
      return s;
    }
    case "leave": {
      if (s.status === "playing") fail("Round in progress: your seat stays saved, come back with the link");
      s.seats.splice(seatIdx, 1);
      pushLog(s, `${me.nickname} left`);
      if (isHost && s.seats.length) s.hostId = s.seats[0].playerId;
      if (s.dealer >= s.seats.length) s.dealer = -1;
      return s;
    }
    case "kick": {
      hostOnly();
      if (s.status === "playing") fail("Wait until the round ends");
      const i = s.seats.findIndex((x) => x.playerId === action.playerId);
      if (i < 0 || action.playerId === playerId) fail("Cannot remove that player");
      pushLog(s, `${s.seats[i].nickname} was removed`);
      s.seats.splice(i, 1);
      if (s.dealer >= s.seats.length) s.dealer = -1;
      return s;
    }
    case "toLobby":
    case "endSession": {
      hostOnly();
      s.status = "lobby";
      s.game = null;
      if (action.type === "endSession") {
        s.result = null;
        s.round = 0;
        s.dealer = -1;
        s.history = [];
        for (const seat of s.seats) s.scores[seat.playerId] = 0;
        pushLog(s, "Host ended the session: scores reset");
      } else pushLog(s, "Back to the lobby");
      for (const seat of s.seats) seat.ready = seat.playerId === s.hostId;
      return s;
    }
  }

  if (s.status !== "playing" || !s.game) fail("No round in progress");
  const g = s.game!;
  const p = g.players[seatIdx];
  const myTurn = g.turn === seatIdx;

  switch (action.type) {
    case "expose": {
      if (p.hasDrawn) fail("Tunnelas can only be exposed before your first draw");
      const cards = action.cards?.length ? uniqueCards(action.cards) : null;
      let melds: Meld[] | null;
      if (cards) {
        removeCards(p.hand, cards);
        melds = partitionTriples(cards, (t) => (openingKind(t) === "tunnela" ? "tunnela" : null));
        if (!melds) fail("Selected cards are not tunnelas (three identical cards)");
      } else {
        melds = [];
        let rest = p.hand;
        for (;;) {
          const found = findTriples(rest, 1, (t) => (openingKind(t) === "tunnela" ? "tunnela" : null));
          if (!found) break;
          melds.push(found[0]);
          rest = removeCards(rest, found[0].cards);
        }
        if (!melds.length) fail("You have no tunnela to expose");
      }
      for (const m of melds!) {
        p.hand = removeCards(p.hand, m.cards);
        p.shown.push({ ...m, exposed: true });
      }
      setEvent(g, seatIdx, "expose");
      pushMove(s, seatIdx, "exposed", melds![0].cards[0], melds!.length);
      pushLog(s, `${me.nickname} exposed ${melds!.length} tunnela${melds!.length > 1 ? "s" : ""}`);
      return s;
    }
    case "autoPlay": {
      const cur = g.players[g.turn];
      if (!ctx.offline.has(cur.playerId)) fail(`${nameOf(s, g.turn)} is still connected`);
      const who = nameOf(s, g.turn);
      if (g.phase === "pickTiplu") {
        g.tiplu = g.stock.splice(tipluIndex(g.stock, Math.floor((ctx.rand ?? Math.random)() * g.stock.length)), 1)[0];
        g.phase = "discard";
      }
      if (g.phase === "draw") {
        if (!refillStock(s, g, ctx.rand)) {
          endRound(s, null, false);
          return s;
        }
        cur.hand.push(g.stock.pop()!);
        cur.hasDrawn = true;
      }
      const options = cur.hand.filter((c) => c !== cur.pickedFromDiscard);
      const card = options[options.length - 1];
      cur.hand = removeCards(cur.hand, [card]);
      g.discard.push(card);
      setEvent(g, g.turn, "auto", card);
      pushMove(s, g.turn, "auto", card);
      pushLog(s, `${who} is away: auto-played ${cardLabel(card)}`);
      advance(g);
      return s;
    }
  }

  if (!myTurn) fail("Not your turn");

  switch (action.type) {
    case "drawStock": {
      if (g.phase !== "draw") fail("You already drew this turn");
      if (!refillStock(s, g, ctx.rand)) {
        pushLog(s, "No cards left to draw: round ends with no winner");
        endRound(s, null, false);
        return s;
      }
      const card = g.stock.pop()!;
      p.hand.push(card);
      p.hasDrawn = true;
      p.pickedFromDiscard = null;
      g.phase = "discard";
      setEvent(g, seatIdx, "drawStock");
      pushMove(s, seatIdx, "drew");
      pushLog(s, `${me.nickname} drew from the stock`);
      return s;
    }
    case "drawDiscard": {
      if (g.phase !== "draw") fail("You already drew this turn");
      const top = g.discard[g.discard.length - 1];
      if (!top) fail("Discard pile is empty");
      if (p.seen && isWild(top, g.tiplu)) {
        const completesDublee = p.seen === "dublees" && p.hand.some((c) => cardKey(c) === cardKey(top));
        if (!completesDublee) fail("After seeing the Tiplu you cannot pick up a discarded wild card");
      }
      g.discard.pop();
      p.hand.push(top);
      p.hasDrawn = true;
      p.pickedFromDiscard = top;
      g.phase = "discard";
      setEvent(g, seatIdx, "drawDiscard", top);
      pushMove(s, seatIdx, "picked", top);
      pushLog(s, `${me.nickname} picked up ${cardLabel(top)}`);
      return s;
    }
    case "discard": {
      if (g.phase !== "discard") fail(g.phase === "draw" ? "Draw a card first" : "Pick the Tiplu first");
      if (action.card === p.pickedFromDiscard) fail("You cannot discard the card you just picked up");
      const rest = removeCards(p.hand, [action.card]);
      // Throwing the last card goes out when everything left forms melds.
      const out = p.seen && g.tiplu ? goingOut(p.seen, rest, g.tiplu) : null;
      p.hand = rest;
      g.discard.push(action.card);
      p.pickedFromDiscard = null;
      if (out) {
        if (p.seen === "dublees") {
          p.hand = removeCards(p.hand, out[0].cards);
          p.shown.push(out[0]);
        }
        setEvent(g, seatIdx, "finish", action.card);
        pushMove(s, seatIdx, "won", action.card);
        pushLog(s, `${me.nickname} went out!`);
        endRound(s, seatIdx, p.seen === "dublees", p.seen === "sequences" ? out : undefined);
        return s;
      }
      setEvent(g, seatIdx, "discard", action.card);
      pushMove(s, seatIdx, "threw", action.card);
      pushLog(s, `${me.nickname} discarded ${cardLabel(action.card)}`);
      advance(g);
      return s;
    }
    case "show": {
      if (g.phase !== "discard") fail("Draw a card first, then show");
      if (p.seen) fail("You have already seen the Tiplu");
      const exposed = p.shown.filter((m) => m.exposed).length;
      const need = Math.max(0, 3 - exposed);
      const cards = action.cards?.length ? uniqueCards(action.cards) : null;
      let melds: Meld[] | null = null;
      let by: "sequences" | "dublees" = "sequences";
      if (cards) {
        removeCards(p.hand, cards);
        if (cards.length === need * 3) melds = partitionTriples(cards, openingKind);
        if (!melds && cards.length === 14) {
          melds = partitionDublees(cards);
          by = "dublees";
        }
        if (!melds)
          fail(
            need === 3
              ? "Select exactly 3 pure sequences / tunnelas (9 cards) or 7 dublees (14 cards)"
              : `Select ${need} more pure sequence${need > 1 ? "s" : ""} / tunnela${need > 1 ? "s" : ""} (${need * 3} cards)`,
          );
      } else {
        melds = findTriples(p.hand, need, openingKind);
        if (!melds) {
          melds = findDublees(p.hand, 7);
          by = "dublees";
          if (melds) melds = melds.slice(0, 7);
        }
        if (!melds) fail(`You need ${need} pure sequence${need === 1 ? "" : "s"} / tunnela${need === 1 ? "" : "s"} or 7 dublees to see`);
      }
      for (const m of melds!) {
        p.hand = removeCards(p.hand, m.cards);
        p.shown.push(m);
      }
      p.seen = by;
      if (p.pickedFromDiscard && !p.hand.includes(p.pickedFromDiscard)) p.pickedFromDiscard = null;
      setEvent(g, seatIdx, "show");
      pushMove(s, seatIdx, "showed", undefined, by === "dublees" ? 7 : 3);
      pushLog(s, `${me.nickname} showed ${by === "dublees" ? "7 dublees" : "sequences"} and saw the Tiplu`);
      if (!g.tiplu) g.phase = "pickTiplu";
      return s;
    }
    case "pickTiplu": {
      if (g.phase !== "pickTiplu") fail("The Tiplu is already chosen");
      const idx = Math.floor(Number(action.index));
      if (!(idx >= 0 && idx < g.stock.length)) fail("Pick a card from the stock");
      g.tiplu = g.stock.splice(tipluIndex(g.stock, idx), 1)[0];
      g.phase = "discard";
      setEvent(g, seatIdx, "tiplu");
      pushMove(s, seatIdx, "tiplu");
      pushLog(s, `${me.nickname} picked the Tiplu and slid it under the stock`);
      return s;
    }
    case "finish": {
      if (g.phase !== "discard") fail("Draw a card first");
      if (!p.seen) fail("You must see the Tiplu before going out");
      // When auto-picking the discard, throw ordinary cards before Maal or jokers.
      const candidates = action.discard
        ? [action.discard]
        : [...p.hand].reverse().sort((x, y) => Number(isWild(x, g.tiplu)) - Number(isWild(y, g.tiplu)));
      if (action.discard && !p.hand.includes(action.discard)) fail("That card is not in your hand");
      const memo = new Map<number, Meld[] | null>();
      const full = (1 << p.hand.length) - 1;
      for (const d of candidates) {
        if (d === p.pickedFromDiscard) continue;
        const rest = removeCards(p.hand, [d]);
        let melds: Meld[] | null = null;
        if (p.seen === "sequences") {
          melds = partitionMelds(p.hand, full & ~(1 << p.hand.indexOf(d)), g.tiplu, memo);
        } else {
          melds = findDublees(rest, 1);
          if (melds) melds = melds.slice(0, 1);
        }
        if (!melds) continue;
        p.hand = rest;
        if (p.seen === "dublees") {
          p.hand = removeCards(p.hand, melds[0].cards);
          p.shown.push(melds[0]);
        }
        g.discard.push(d);
        setEvent(g, seatIdx, "finish", d);
        pushMove(s, seatIdx, "won", d);
        pushLog(s, `${me.nickname} went out! 🎉`);
        endRound(s, seatIdx, p.seen === "dublees", p.seen === "sequences" ? melds : undefined);
        return s;
      }
      return fail(
        p.seen === "sequences"
          ? "Your remaining cards don't all form valid melds yet"
          : "You need an eighth dublee to go out",
      );
    }
  }
  return fail("Unknown action");
}

// Tunnelas exposed at the start: the only ones that earn tunnela points.
export const exposedTunnelas = (p: PlayerGame) => p.shown.filter((m) => m.exposed && m.kind === "tunnela");

// Melds that use every card left in hand (sequence route) or an eighth dublee (dublee route).
export function goingOut(seen: "sequences" | "dublees", rest: CardId[], tiplu: CardId): Meld[] | null {
  if (seen === "dublees") {
    const d = findDublees(rest, 1);
    return d ? d.slice(0, 1) : null;
  }
  if (rest.length % 3 !== 0 || rest.length > 30) return null;
  return partitionMelds(rest, (1 << rest.length) - 1, tiplu);
}

// The Tiplu is never a printed joker: move to the nearest ordinary card.
function tipluIndex(stock: CardId[], idx: number): number {
  for (let d = 0; d < stock.length; d++)
    for (const i of [idx + d, idx - d]) if (i >= 0 && i < stock.length && !isMan(stock[i])) return i;
  return idx;
}

function advance(g: Game) {
  g.turn = (g.turn + 1) % g.players.length;
  g.phase = "draw";
  for (const pl of g.players) pl.pickedFromDiscard = null;
}
