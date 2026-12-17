import { requirePlayer } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { viewRoom } from "@/lib/server/rooms";

export const dynamic = "force-dynamic";

export const GET = handle(async (req, code) => viewRoom(code, await requirePlayer(req)));
