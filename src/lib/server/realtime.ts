// Pings room subscribers over Supabase Realtime broadcast. Payloads never carry private cards.
export async function broadcast(code: string, event: string, payload: Record<string, unknown>) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: `room-${code}`, event, payload }] }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Clients also poll, so a missed ping only delays the update.
  }
}
