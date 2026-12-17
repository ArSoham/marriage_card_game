import { NextResponse } from "next/server";
import { GameError } from "../game/engine";
import { Unauthorized } from "./auth";
import { NotFound } from "./store";

export function handle(fn: (req: Request, code: string) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<{ code?: string }> }) => {
    try {
      const { code = "" } = (await ctx.params) ?? {};
      const body = await fn(req, code.toUpperCase());
      return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      const status = e instanceof Unauthorized ? 401 : e instanceof NotFound ? 404 : e instanceof GameError ? 400 : 500;
      if (status === 500) console.error(e);
      const message = status === 500 ? "Server error, try again" : (e as Error).message;
      return NextResponse.json({ error: message }, { status });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}
