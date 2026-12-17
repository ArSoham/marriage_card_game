import { requirePlayer } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { join } from "@/lib/server/rooms";

export const dynamic = "force-dynamic";

export const POST = handle(async (req, code) => join(code, await requirePlayer(req)));
