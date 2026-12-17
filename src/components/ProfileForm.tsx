"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { AVATARS, NICKNAME_IDEAS } from "@/lib/avatars";
import { loadSession, saveProfile, type Session } from "@/lib/client/session";

export function ProfileForm({ onDone, cta = "JOIN THE TABLE" }: { onDone: (s: Session) => void; cta?: string }) {
  const prev = typeof window !== "undefined" ? loadSession() : null;
  const [nickname, setNickname] = useState(prev?.nickname ?? "");
  const [avatar, setAvatar] = useState(prev?.avatar ?? AVATARS[Math.floor(Math.random() * AVATARS.length)].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await saveProfile(nickname, avatar));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-md space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-cream/80">Timro naam ke ho?</span>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={18}
          placeholder="Nickname"
          autoComplete="off"
          className="w-full rounded-xl border-2 border-cream/20 bg-felt-900/70 px-4 py-3 text-lg font-bold text-cream placeholder:text-cream/30 focus:border-marigold focus:outline-none"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {NICKNAME_IDEAS.map((n) => (
          <button
            type="button"
            key={n}
            onClick={() => setNickname(n)}
            className="rounded-full bg-cream/10 px-3 py-1.5 text-sm font-bold text-cream/90 hover:bg-cream/20"
          >
            {n}
          </button>
        ))}
      </div>
      <div>
        <span className="mb-2 block text-sm font-bold text-cream/80">Avatar chha:</span>
        <div className="grid grid-cols-6 gap-2">
          {AVATARS.map((a) => (
            <motion.button
              type="button"
              key={a.id}
              whileTap={{ scale: 0.9 }}
              animate={{ scale: avatar === a.id ? 1.1 : 1 }}
              onClick={() => setAvatar(a.id)}
              className={`grid aspect-square place-items-center rounded-full text-2xl ${
                avatar === a.id ? "ring-4 ring-marigold" : "opacity-75 hover:opacity-100"
              }`}
              style={{ background: a.bg }}
              aria-label={a.id}
            >
              {a.emoji}
            </motion.button>
          ))}
        </div>
      </div>
      {error && <p className="rounded-lg bg-sindoor/20 px-3 py-2 text-sm font-bold text-red-200">{error}</p>}
      <button
        disabled={busy || nickname.trim().length < 2}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-marigold py-3.5 font-display text-xl font-extrabold text-ink shadow-[0_4px_0_var(--color-marigold-dark)] transition active:translate-y-1 active:shadow-none disabled:opacity-50"
      >
        {busy && <Loader2 className="h-5 w-5 animate-spin" />} {cta}
      </button>
    </form>
  );
}

export function Title({ small }: { small?: boolean }) {
  return (
    <div className="text-center">
      <h1 className={`font-display font-extrabold leading-none tracking-wide text-cream ${small ? "text-4xl" : "text-6xl sm:text-7xl"}`}>
        MARRIAGE
      </h1>
      <p className={`font-display font-bold tracking-[0.3em] text-marigold ${small ? "text-sm" : "text-lg sm:text-xl"}`}>VANDOL EDITION</p>
    </div>
  );
}
