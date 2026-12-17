import { NextResponse } from "next/server";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

// Setup check: says which settings are present and whether the database answers. Never returns secret values.
export async function GET() {
  const url = process.env.DATABASE_URL ?? "";
  const checks = {
    DATABASE_URL: url ? (/pooler\.supabase\.com:5432\//.test(url) ? "set (session pooler, port 5432)" : "set, but not the Session pooler (port 5432) string") : "missing",
    passwordPlaceholder: url.includes("[YOUR-PASSWORD]") ? "still contains [YOUR-PASSWORD]: replace it with your real password" : "ok",
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ? "set" : "missing",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "set" : "missing",
    database: "not tested",
  };
  try {
    await getStore().findPlayer("health-check");
    checks.database = "ok";
  } catch (e) {
    checks.database = `error: ${(e as Error).message.replace(/postgres(ql)?:\/\/\S+/g, "<url>")}`;
  }
  return NextResponse.json(checks, { headers: { "Cache-Control": "no-store" } });
}
