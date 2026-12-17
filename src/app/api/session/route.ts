import { randomBytes, randomUUID } from "node:crypto";
import { cleanAvatar, cleanNickname, hashToken } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

// Creates an anonymous player, or renames the one owning the given token.
export const POST = handle(async (req) => {
  const body = await readJson(req);
  const nickname = cleanNickname(body.nickname);
  const avatar = cleanAvatar(body.avatar);
  const store = getStore();
  const token = typeof body.token === "string" ? body.token : "";
  const existing = token.length >= 20 ? await store.findPlayer(hashToken(token)) : null;
  if (existing) {
    await store.savePlayer({ ...existing, nickname, avatar }, hashToken(token));
    return { playerId: existing.id, token, nickname, avatar };
  }
  const fresh = randomBytes(32).toString("base64url");
  const id = randomUUID();
  await store.savePlayer({ id, nickname, avatar }, hashToken(fresh));
  return { playerId: id, token: fresh, nickname, avatar };
});
