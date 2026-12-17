import { GameError, type Action } from "@/lib/game/engine";
import { requirePlayer } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { act } from "@/lib/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handle(async (req, code) => {
  const player = await requirePlayer(req);
  const body = await readJson(req);
  const action = body.action as Action;
  if (!action || typeof action.type !== "string") throw new GameError("Missing action");
  return act(code, player, action, typeof body.actionId === "string" ? body.actionId.slice(0, 64) : "");
});
