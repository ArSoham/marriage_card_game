import { createHash } from "node:crypto";
import { AVATARS } from "../avatars";
import { GameError } from "../game/engine";
import { getStore, PlayerRow } from "./store";

export class Unauthorized extends Error {}

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function requirePlayer(req: Request): Promise<PlayerRow> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (token.length < 20) throw new Unauthorized("Pick a nickname first");
  const p = await getStore().findPlayer(hashToken(token));
  if (!p) throw new Unauthorized("Session expired: pick your nickname again");
  return p;
}

export function cleanNickname(raw: unknown): string {
  const s = String(raw ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 18);
  if (s.length < 2) throw new GameError("Nickname must be at least 2 characters");
  return s;
}

export const cleanAvatar = (raw: unknown) => (AVATARS.some((a) => a.id === raw) ? String(raw) : AVATARS[0].id);
