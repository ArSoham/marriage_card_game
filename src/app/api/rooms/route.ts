import { requirePlayer } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { createRoom } from "@/lib/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handle(async (req) => createRoom(await requirePlayer(req)));
