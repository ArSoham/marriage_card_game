"use client";

import { motion } from "framer-motion";
import { DoorOpen, Loader2, Pencil, PlusCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar, Watermark } from "@/components/Avatar";
import { PlayingCard } from "@/components/PlayingCard";
import { ProfileForm, Title } from "@/components/ProfileForm";
import { api, loadSession, type Session } from "@/lib/client/session";

export default function Home() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSession(loadSession());
    setReady(true);
  }, []);

  const create = async () => {
    setBusy("create");
    setError(null);
    try {
      const { code } = await api<{ code: string }>("/api/rooms", { method: "POST" });
      router.push(`/room/${code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length < 4) return setError("Room code is 5 letters");
    setBusy("join");
    router.push(`/room/${c}`);
  };

  return (
    <main className="relative min-h-dvh overflow-hidden bg-felt-800">
      <Watermark />
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-6 px-5 py-8">
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex flex-col items-center gap-3">
          <div className="flex -space-x-6">
            {["H-1-0", "S-13-0", "D-7-0"].map((c, i) => (
              <motion.div key={c} initial={{ rotate: 0 }} animate={{ rotate: (i - 1) * 14, y: i === 1 ? -8 : 0 }} transition={{ delay: 0.2 }}>
                <PlayingCard id={c} size="mini" className="[--mini-h:72px]" />
              </motion.div>
            ))}
          </div>
          <Title />
          <p className="text-center text-lg font-bold text-cream/80">&ldquo;Taash khelne ho? Saathi haru bolau!&rdquo;</p>
        </motion.div>

        {!ready ? null : !session || editing ? (
          <ProfileForm
            cta={session ? "CONTINUE" : "JOIN THE TABLE"}
            onDone={(s) => {
              setSession(s);
              setEditing(false);
            }}
          />
        ) : (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-xl space-y-4">
            <div className="flex items-center justify-center gap-3">
              <Avatar id={session.avatar} size={44} />
              <span className="font-display text-2xl font-bold">{session.nickname}</span>
              <button onClick={() => setEditing(true)} className="rounded-full p-2 text-cream/60 hover:bg-cream/10" aria-label="Edit profile">
                <Pencil className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={create}
                disabled={!!busy}
                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-marigold/60 bg-felt-700 p-6 text-center shadow-lg hover:bg-felt-600"
              >
                {busy === "create" ? <Loader2 className="h-10 w-10 animate-spin text-marigold" /> : <PlusCircle className="h-10 w-10 text-marigold" />}
                <span className="font-display text-2xl font-extrabold">CREATE A ROOM</span>
                <span className="text-sm text-cream/70">Naya table banau, saathi lai link pathau</span>
              </motion.button>
              <form onSubmit={join} className="flex flex-col items-center gap-2 rounded-2xl border-2 border-cream/20 bg-felt-700 p-6 shadow-lg">
                <DoorOpen className="h-10 w-10 text-cream" />
                <span className="font-display text-2xl font-extrabold">JOIN A ROOM</span>
                <div className="flex w-full gap-2">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    maxLength={5}
                    placeholder="CODE"
                    autoCapitalize="characters"
                    className="min-w-0 flex-1 rounded-lg border-2 border-cream/20 bg-felt-900/70 px-3 py-2 text-center font-display text-xl font-bold tracking-[0.3em] text-cream placeholder:text-cream/30 focus:border-marigold focus:outline-none"
                  />
                  <button disabled={!!busy} className="rounded-lg bg-cream px-4 font-display text-lg font-extrabold text-ink">
                    {busy === "join" ? <Loader2 className="h-5 w-5 animate-spin" /> : "GO"}
                  </button>
                </div>
              </form>
            </div>
            {error && <p className="text-center font-bold text-red-300">{error}</p>}
          </motion.div>
        )}
        <p className="text-xs text-cream/40">2–5 players · 3 decks · 21 cards each · no signup</p>
      </div>
    </main>
  );
}
