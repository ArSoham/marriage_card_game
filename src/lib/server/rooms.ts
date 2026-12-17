import { after } from "next/server";
import { randomInt } from "node:crypto";
import { Action, applyAction, GameError, joinRoom, newRoom } from "../game/engine";
import { viewFor } from "../game/view";
import { isValidReaction } from "../stickers";
import { PlayerRow, getStore } from "./store";
import { broadcast } from "./realtime";

const ONLINE_SECONDS = 20;
const AWAY_SECONDS = 45;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const seatFor = (p: PlayerRow) => ({ playerId: p.id, nickname: p.nickname, avatar: p.avatar, ready: false });

const ping = (code: string, event: string, payload: Record<string, unknown>) =>
  after(() => broadcast(code, event, payload));

export async function viewRoom(code: string, player: PlayerRow) {
  const store = getStore();
  await store.touch(code, player.id);
  // allSettled so no query is left running after the response (Vercel freezes the function then).
  const results = await Promise.allSettled([
    store.readRoom(code),
    store.onlineSince(code, ONLINE_SECONDS),
    store.recentReactions(code, 8000),
  ] as const);
  for (const r of results) if (r.status === "rejected") throw r.reason;
  const [room, online, reactions] = results.map((r) => (r as PromiseFulfilledResult<unknown>).value) as [
    Awaited<ReturnType<typeof store.readRoom>>,
    Set<string>,
    Awaited<ReturnType<typeof store.recentReactions>>,
  ];
  if (!room) throw new GameError("Room not found. Check the code.");
  const now = Date.now();
  return {
    view: viewFor(room.state, room.version, player.id, online),
    reactions: reactions.map((r) => ({ ...r, age: Math.max(0, now - r.at) })),
  };
}

export async function createRoom(player: PlayerRow) {
  const store = getStore();
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    if (await store.createRoom(newRoom(code, { ...seatFor(player), ready: true }))) return { code };
  }
  throw new Error("Could not create a room");
}

export async function join(code: string, player: PlayerRow) {
  const r = await getStore().withRoom(code, (state) => ({ state: joinRoom(state, seatFor(player)), out: null }));
  ping(code, "update", { v: r.version });
  return viewRoom(code, player);
}

export async function act(code: string, player: PlayerRow, action: Action, actionId: string) {
  const store = getStore();
  const online = await store.onlineSince(code, AWAY_SECONDS);
  const r = await store.withRoom(code, (state) => {
    if (actionId && state.actionIds.includes(actionId)) return { out: null }; // duplicate submit
    const offline = new Set(state.seats.map((s) => s.playerId).filter((id) => !online.has(id)));
    const next = applyAction(state, player.id, action, { offline });
    if (actionId) next.actionIds = [...next.actionIds, actionId].slice(-60);
    return { state: next, out: null };
  });
  if (r.changed) ping(code, "update", { v: r.version });
  return viewRoom(code, player);
}

export async function react(code: string, player: PlayerRow, kind: string, target?: string) {
  if (!isValidReaction(kind)) throw new GameError("Unknown sticker");
  const store = getStore();
  const room = await store.readRoom(code);
  if (!room?.state.seats.some((s) => s.playerId === player.id)) throw new GameError("Join the table first");
  const throwing = kind.startsWith("throw:");
  if (throwing && (!target || target === player.id || !room.state.seats.some((s) => s.playerId === target))) throw new GameError("Pick another player to throw at");
  await store.touch(code, player.id);
  const r = await store.addReaction(code, player.id, kind, 1500, throwing ? target : null);
  if (!r) throw new GameError("Thamma! Wait a moment before the next sticker");
  ping(code, "reaction", { ...r });
  return { reaction: r };
}
