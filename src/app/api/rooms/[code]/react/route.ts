import { requirePlayer } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { react } from "@/lib/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handle(async (req, code) => {
  const player = await requirePlayer(req);
  const body = await readJson(req);
  return react(code, player, String(body.kind ?? ""), typeof body.target === "string" ? body.target : undefined);
});
