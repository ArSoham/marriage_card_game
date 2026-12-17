"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AVATARS, NICKNAME_IDEAS, avatarOf } from "@/lib/avatars";
import { loadSession, saveProfile, type Session } from "@/lib/client/session";

export function Title({ small }: { small?: boolean }) {
  return (
    <div className="text-center">
      <h1
        className={`font-display font-extrabold leading-none tracking-wide text-cream drop-shadow-[0_4px_0_rgba(0,0,0,0.35)] ${
          small ? "text-4xl" : "text-5xl sm:text-7xl"
        }`}
      >
        MARRIAGE
      </h1>
      <p className={`font-display font-bold tracking-[0.3em] text-marigold ${small ? "text-sm" : "text-base sm:text-xl"}`}>VANDOL EDITION</p>
    </div>
  );
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-1.5 font-display text-xs font-bold uppercase tracking-[0.2em] text-cream/60">{children}</div>
);

const Divider = ({ label }: { label?: string }) => (
  <div className="my-3 flex items-center gap-3">
    <div className="h-px flex-1 bg-cream/15" />
    {label && <span className="font-display text-xs font-bold uppercase tracking-widest text-cream/50">{label}</span>}
    <div className="h-px flex-1 bg-cream/15" />
  </div>
);

const chunky = "rounded-xl font-display font-extrabold uppercase tracking-wider transition active:translate-y-[3px] active:shadow-none disabled:opacity-50";

interface Props {
  // "home": nickname + create/join. "invite": nickname + one button to take the seat.
  mode: "home" | "invite";
  onCreate?: (s: Session) => Promise<void>;
  onJoin?: (s: Session, code: string) => Promise<void> | void;
  onReady?: (s: Session) => void;
}

// Single entry card: nickname (with avatar) on top, room actions below.
export function EntryPanel({ mode, onCreate, onJoin, onReady }: Props) {
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATARS[0].id);
  const [pickAvatar, setPickAvatar] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRoom, setLastRoom] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = loadSession();
    if (s) {
      setNickname(s.nickname);
      setAvatar(s.avatar);
    } else setAvatar(AVATARS[Math.floor(Math.random() * AVATARS.length)].id);
    setLastRoom(localStorage.getItem("vandol.lastRoom"));
  }, []);

  const withProfile = async (kind: "create" | "join", fn: (s: Session) => Promise<void> | void) => {
    if (nickname.trim().length < 2) {
      setError("Pahila nickname lekha (2+ letters)");
      nameRef.current?.focus();
      return;
    }
    setBusy(kind);
    setError(null);
    try {
      await fn(await saveProfile(nickname, avatar));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const join = (e?: React.FormEvent, roomCode = code) => {
    e?.preventDefault();
    const c = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length < 4) return setError("Room code is 5 letters");
    withProfile("join", (s) => onJoin?.(s, c));
  };

  const a = avatarOf(avatar);

  return (
    <div className="w-full max-w-md rounded-2xl border-2 border-black/30 bg-felt-900/85 p-4 shadow-[0_8px_0_rgba(0,0,0,0.3)] backdrop-blur sm:p-5">
      <SectionLabel>Your nickname</SectionLabel>
      <div className="relative flex gap-2">
        <button
          type="button"
          onClick={() => setPickAvatar((v) => !v)}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border-2 border-cream/20 text-3xl"
          style={{ background: a.bg }}
          aria-label="Choose avatar"
        >
          {a.emoji}
        </button>
        <input
          ref={nameRef}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && mode === "invite" && withProfile("join", (s) => onReady?.(s))}
          maxLength={18}
          placeholder="Tiplu King"
          autoComplete="off"
          enterKeyHint="done"
          className="h-14 min-w-0 flex-1 rounded-xl border-2 border-cream/15 bg-black/40 px-4 font-display text-xl font-bold text-cream placeholder:text-cream/25 focus:border-marigold focus:outline-none"
        />
        <AnimatePresence>
          {pickAvatar && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="absolute left-0 top-16 z-20 grid w-full grid-cols-6 gap-2 rounded-xl border border-cream/15 bg-felt-900 p-2 shadow-2xl"
            >
              {AVATARS.map((x) => (
                <button
                  type="button"
                  key={x.id}
                  onClick={() => {
                    setAvatar(x.id);
                    setPickAvatar(false);
                  }}
                  className={`grid aspect-square place-items-center rounded-full text-2xl ${avatar === x.id ? "ring-4 ring-marigold" : ""}`}
                  style={{ background: x.bg }}
                  aria-label={x.id}
                >
                  {x.emoji}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="no-scrollbar -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1">
        {NICKNAME_IDEAS.map((n) => (
          <button
            type="button"
            key={n}
            onClick={() => setNickname(n)}
            className="shrink-0 rounded-full bg-cream/10 px-2.5 py-1 text-xs font-bold text-cream/80 hover:bg-cream/20"
          >
            {n}
          </button>
        ))}
      </div>

      <Divider />

      {mode === "invite" ? (
        <button
          onClick={() => withProfile("join", (s) => onReady?.(s))}
          disabled={!!busy}
          className={`${chunky} flex h-16 w-full items-center justify-center gap-2 bg-marigold text-2xl text-ink shadow-[0_5px_0_var(--color-marigold-dark)]`}
        >
          {busy && <Loader2 className="h-6 w-6 animate-spin" />} Join the table
        </button>
      ) : (
        <>
          <button
            onClick={() => withProfile("create", (s) => onCreate!(s))}
            disabled={!!busy}
            className={`${chunky} flex h-16 w-full items-center justify-center gap-2 bg-marigold text-2xl text-ink shadow-[0_5px_0_var(--color-marigold-dark)]`}
          >
            {busy === "create" && <Loader2 className="h-6 w-6 animate-spin" />} Create a room
          </button>
          <Divider label="or join" />
          <form onSubmit={join} className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={5}
              placeholder="CODE"
              autoCapitalize="characters"
              autoComplete="off"
              enterKeyHint="go"
              className="h-14 min-w-0 flex-1 rounded-xl border-2 border-cream/15 bg-black/40 text-center font-display text-2xl font-extrabold tracking-[0.4em] text-cream placeholder:text-cream/20 focus:border-marigold focus:outline-none"
            />
            <button
              disabled={!!busy}
              className={`${chunky} flex h-14 w-28 items-center justify-center bg-sindoor text-xl text-cream shadow-[0_5px_0_#7c1d22]`}
            >
              {busy === "join" ? <Loader2 className="h-6 w-6 animate-spin" /> : "Join"}
            </button>
          </form>
          {lastRoom && (
            <button onClick={() => join(undefined, lastRoom)} className="mt-3 w-full text-center text-sm font-bold text-cream/60 underline-offset-4 hover:underline">
              Continue last room <span className="tracking-widest text-marigold">{lastRoom}</span>
            </button>
          )}
        </>
      )}
      {error && <p className="mt-3 rounded-lg bg-sindoor/25 px-3 py-2 text-center text-sm font-bold text-red-100">{error}</p>}
    </div>
  );
}
