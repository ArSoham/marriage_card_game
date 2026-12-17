import { CardId, maalRole } from "./cards";
import type { Meld } from "./melds";
import { countMaal } from "./scoring";
import { exposedTunnelas } from "./engine";
import { withDefaults } from "./types";
import type { ChatMessage, GameEvent, Move, Phase, RoomState, RoundResult, RoundSummary, SeenBy, Settings } from "./types";

export interface SeatView {
  playerId: string;
  nickname: string;
  avatar: string;
  ready: boolean;
  online: boolean;
  isHost: boolean;
  score: number;
  cardCount: number | null;
  seen: SeenBy;
  shown: Meld[];
}

export interface MeView {
  seat: number;
  hand: CardId[];
  seen: SeenBy;
  canExpose: boolean;
  pickedFromDiscard: CardId | null;
  maal: { points: number; tunnelaPoints: number; lines: string[] } | null;
}

export interface GameView {
  turn: number;
  phase: Phase;
  stockCount: number;
  discardTop: CardId | null;
  discardCount: number;
  tipluChosen: boolean;
  tiplu: CardId | null; // only for players who have seen it
  wild: CardId[] | null;
  event: GameEvent;
}

export interface RoomView {
  code: string;
  version: number;
  status: RoomState["status"];
  hostId: string;
  round: number;
  settings: Settings;
  seats: SeatView[];
  me: MeView | null;
  game: GameView | null;
  result: RoundResult | null;
  log: string[];
  history: RoundSummary[];
  chat: ChatMessage[];
  moves: Move[];
}

// Builds what one player is allowed to see: never other hands, never an unseen Tiplu.
export function viewFor(state: RoomState, version: number, playerId: string, online: Set<string>): RoomView {
  const g = state.game;
  const seatIdx = state.seats.findIndex((s) => s.playerId === playerId);
  const mine = g && seatIdx >= 0 ? g.players[seatIdx] : null;
  const canSeeTiplu = !!mine?.seen && !!g?.tiplu;
  return {
    code: state.code,
    version,
    status: state.status,
    hostId: state.hostId,
    round: state.round,
    settings: withDefaults(state.settings),
    seats: state.seats.map((s, i) => {
      const pg = g?.players[i];
      return {
        playerId: s.playerId,
        nickname: s.nickname,
        avatar: s.avatar,
        ready: s.ready,
        online: online.has(s.playerId),
        isHost: s.playerId === state.hostId,
        score: state.scores[s.playerId] ?? 0,
        cardCount: pg ? pg.hand.length : null,
        seen: pg?.seen ?? null,
        shown: pg?.shown ?? [],
      };
    }),
    me:
      seatIdx < 0
        ? null
        : {
            seat: seatIdx,
            hand: mine?.hand ?? [],
            seen: mine?.seen ?? null,
            canExpose: !!mine && !mine.hasDrawn && state.status === "playing",
            pickedFromDiscard: mine?.pickedFromDiscard ?? null,
            maal:
              canSeeTiplu && mine
                ? countMaal(
                    [...mine.hand, ...mine.shown.flatMap((m) => m.cards)],
                    g!.tiplu,
                    withDefaults(state.settings).scoring,
                    exposedTunnelas(mine),
                  )
                : null,
          },
    game: g
      ? {
          turn: g.turn,
          phase: g.phase,
          stockCount: g.stock.length,
          discardTop: g.discard[g.discard.length - 1] ?? null,
          discardCount: g.discard.length,
          tipluChosen: !!g.tiplu,
          tiplu: canSeeTiplu ? g.tiplu : null,
          wild: canSeeTiplu ? wildKinds(g.tiplu!) : null,
          event: g.event,
        }
      : null,
    result: state.status === "roundEnd" ? state.result : null,
    log: state.log.slice(-60),
    history: state.history ?? [],
    chat: state.chat ?? [],
    moves: state.moves ?? [],
  };
}

// One representative of each wild rank/suit so the client can mark wild cards.
function wildKinds(tiplu: CardId): CardId[] {
  const out: CardId[] = [];
  for (const s of ["S", "H", "D", "C"])
    for (let r = 1; r <= 13; r++) {
      const id = `${s}-${r}-0`;
      if (maalRole(id, tiplu)) out.push(id);
    }
  return out;
}
