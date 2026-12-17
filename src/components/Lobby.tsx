"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Crown, LogOut, Play, RotateCcw, Settings2, Share2, UserX, Wifi, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { RoomView } from "@/lib/game/view";
import type { GameMode, Settings } from "@/lib/game/types";
import type { useRoom } from "@/lib/client/useRoom";
import { Avatar, Watermark } from "./Avatar";
import { Title } from "./EntryPanel";
import { FullscreenButton } from "./Overlays";

type Room = ReturnType<typeof useRoom>;

const MODES: { id: GameMode; name: string; desc: string }[] = [
  { id: "standard", name: "Standard", desc: "Sabai ko maal count hunchha" },
  { id: "murder", name: "Murder", desc: "Unseen player ko maal count hudaina" },
  { id: "kidnap", name: "Kidnap", desc: "Jitne le unseen ko maal lagchha" },
];

export function Lobby({ room, view }: { room: Room; view: RoomView }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const me = view.seats[view.me!.seat];
  const isHost = view.hostId === me.playerId;
  const link = typeof window !== "undefined" ? `${window.location.origin}/room/${view.code}` : "";

  const copy = async () => {
    const text = `Marriage khelna aija! Room ${view.code}: ${link}`;
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ title: "Marriage · Vandol Edition", text, url: link });
      else await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* share sheet dismissed */
    }
  };

  const leave = async () => {
    if (await room.act({ type: "leave" })) {
      localStorage.removeItem("vandol.lastRoom");
      router.push("/");
    }
  };

  return (
    <main className="relative min-h-dvh bg-felt-800">
      <Watermark />
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 px-4 py-5 short:gap-2 short:py-2">
        <header className="flex items-center justify-between gap-2">
          <Title small />
          <div className="ml-auto text-right">
            <div className="text-xs font-bold uppercase tracking-widest text-cream/60">Room code</div>
            <div className="font-display text-3xl font-extrabold tracking-[0.25em] text-marigold short:text-2xl">{view.code}</div>
          </div>
          <FullscreenButton />
        </header>

        <div className="flex flex-wrap gap-2 short:[&>button]:py-2">
          <button onClick={copy} className="flex items-center gap-2 rounded-xl bg-cream px-4 py-3 font-bold text-ink">
            {copied ? <Check className="h-5 w-5" /> : /Mobi|Android/i.test(globalThis.navigator?.userAgent ?? "") ? <Share2 className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            {copied ? "Copied!" : "Copy invite link"}
          </button>
          <button onClick={() => setShowSettings((v) => !v)} className="flex items-center gap-2 rounded-xl bg-cream/10 px-4 py-3 font-bold">
            <Settings2 className="h-5 w-5" /> Rules: <span className="capitalize text-marigold">{view.settings.mode}</span>
          </button>
          <button onClick={leave} className="ml-auto flex items-center gap-2 rounded-xl bg-sindoor/80 px-4 py-3 font-bold">
            <LogOut className="h-5 w-5" /> Leave
          </button>
        </div>

        <AnimatePresence>{showSettings && <SettingsPanel view={view} room={room} editable={isHost} />}</AnimatePresence>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 short:grid-cols-5 short:gap-2">
          {Array.from({ length: 5 }, (_, i) => view.seats[i]).map((s, i) =>
            s ? (
              <motion.div
                layout
                key={s.playerId}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`relative flex items-center gap-3 rounded-2xl border-2 bg-felt-700/90 p-3 short:flex-col short:gap-1 short:p-2 short:text-center ${s.ready ? "border-emerald-400/70" : "border-cream/10"}`}
              >
                <Avatar id={s.avatar} size="clamp(36px, 10dvh, 52px)" />
                <div className="min-w-0 flex-1 short:w-full">
                  <div className="flex items-center gap-1.5 truncate font-display text-lg font-bold short:justify-center short:text-base">
                    {s.isHost && <Crown className="h-4 w-4 shrink-0 text-marigold" />}
                    <span className="truncate">{s.nickname}</span>
                    {s.playerId === me.playerId && <span className="text-xs text-cream/50 short:hidden">(you)</span>}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-cream/70 short:justify-center short:text-xs">
                    {s.online ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-red-300" />}
                    <span className={s.ready ? "font-bold text-emerald-300" : ""}>{s.ready ? "Ready" : "Not ready"}</span>
                    {view.round > 0 && <span className="ml-auto font-bold short:ml-0 text-marigold">{s.score > 0 ? `+${s.score}` : s.score} pts</span>}
                  </div>
                </div>
                {isHost && !s.isHost && (
                  <button onClick={() => room.act({ type: "kick", playerId: s.playerId })} className="rounded-full p-2 text-cream/50 hover:bg-cream/10 short:absolute short:right-0 short:top-0" aria-label="Remove player">
                    <UserX className="h-4 w-4" />
                  </button>
                )}
              </motion.div>
            ) : (
              <div key={`empty-${i}`} className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-cream/15 p-3 text-cream/40 short:flex-col short:gap-1 short:p-2 short:text-sm">
                <div className="h-[clamp(36px,10dvh,52px)] w-[clamp(36px,10dvh,52px)] rounded-full border-2 border-dashed border-cream/20" />
                <span className="font-bold">Saathi kurdai…</span>
              </div>
            ),
          )}
        </section>

        <div className="mt-auto flex flex-col items-center gap-3 pb-2 sm:flex-row sm:justify-center short:flex-row short:justify-center short:gap-2 short:pb-0 short:[&>button]:w-auto short:[&>button]:py-2.5">
          <button
            onClick={() => room.act({ type: "ready", ready: !me.ready })}
            className={`w-full rounded-xl px-6 py-3.5 font-display text-xl font-extrabold sm:w-auto ${me.ready ? "bg-emerald-500 text-ink" : "bg-cream/15"}`}
          >
            {me.ready ? "✓ READY" : "I'M READY"}
          </button>
          {isHost ? (
            <button
              onClick={() => room.act({ type: "start" })}
              disabled={view.seats.length < 2 || room.busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-marigold px-8 py-3.5 font-display text-xl font-extrabold text-ink shadow-[0_4px_0_var(--color-marigold-dark)] active:translate-y-1 active:shadow-none disabled:opacity-40 sm:w-auto"
            >
              <Play className="h-5 w-5 fill-ink" /> {view.round > 0 ? "START NEXT ROUND" : "START GAME"}
            </button>
          ) : (
            <p className="text-center font-bold text-cream/60">Host le game start garna parkhi basa…</p>
          )}
          {isHost && view.round > 0 && (
            <button onClick={() => confirm("Reset everyone's score and end this session?") && room.act({ type: "endSession" })} className="flex items-center gap-2 rounded-xl bg-cream/10 px-4 py-3 font-bold">
              <RotateCcw className="h-4 w-4" /> End session
            </button>
          )}
        </div>
        {view.seats.length < 2 && <p className="text-center text-sm text-cream/60">Kamti ma 2 jana chahinchha. Invite link pathau!</p>}
        {room.error && <p className="text-center font-bold text-red-300">{room.error}</p>}
      </div>
    </main>
  );
}

type Path = (string | number)[];
const SCORE_FIELDS: { label: string; path: Path }[] = [
  { label: "1 Tiplu", path: ["tiplu", 0] },
  { label: "2 Tiplus", path: ["tiplu", 1] },
  { label: "1 Poplu / Jhiplu", path: ["popluJhiplu", 0] },
  { label: "2 same Poplu/Jhiplu", path: ["popluJhiplu", 1] },
  { label: "3 same Poplu/Jhiplu", path: ["popluJhiplu", 2] },
  { label: "1 Alter", path: ["alter", 0] },
  { label: "2 Alters", path: ["alter", 1] },
  { label: "3 Alters", path: ["alter", 2] },
  { label: "1 Man card", path: ["man", 0] },
  { label: "2 Man cards", path: ["man", 1] },
  { label: "3 Man cards", path: ["man", 2] },
  { label: "Marriage", path: ["marriage", 0] },
  { label: "2 Marriages", path: ["marriage", 1] },
  { label: "Normal Tunnela", path: ["tunnela", "normal"] },
  { label: "Joker Tunnela", path: ["tunnela", "joker"] },
  { label: "Poplu Tunnela", path: ["tunnela", "poplu"] },
  { label: "Jhiplu Tunnela", path: ["tunnela", "jhiplu"] },
  { label: "Alter Tunnela", path: ["tunnela", "alter"] },
  { label: "Man card Tunnela", path: ["tunnela", "man"] },
  { label: "Winner: per seen player", path: ["outSeen"] },
  { label: "Winner: per unseen player", path: ["outUnseen"] },
  { label: "8 Dublee bonus (each)", path: ["dubleeBonus"] },
];

function SettingsPanel({ view, room, editable }: { view: RoomView; room: Room; editable: boolean }) {
  const [draft, setDraft] = useState<Settings>(view.settings);
  const get = (path: Path): number => path.reduce((o: never, k) => (o as Record<string, never>)[k], draft.scoring as never);
  const set = (path: Path, value: number) =>
    setDraft((d) => {
      const scoring = structuredClone(d.scoring) as unknown as Record<string | number, Record<string | number, number>>;
      if (path.length === 1) (scoring as unknown as Record<string, number>)[path[0]] = value;
      else scoring[path[0]][path[1]] = value;
      return { ...d, scoring: scoring as unknown as Settings["scoring"] };
    });
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.settings);

  return (
    <motion.section initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      <div className="space-y-4 rounded-2xl bg-felt-900/80 p-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              disabled={!editable}
              onClick={() => setDraft((d) => ({ ...d, mode: m.id }))}
              className={`rounded-xl border-2 p-3 text-left ${draft.mode === m.id ? "border-marigold bg-marigold/15" : "border-cream/10"}`}
            >
              <div className="font-display text-lg font-bold">{m.name}</div>
              <div className="text-sm text-cream/70">{m.desc}</div>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 rounded-xl bg-cream/5 px-3 py-2">
          <input
            type="checkbox"
            disabled={!editable}
            checked={draft.manCards}
            onChange={(e) => setDraft((d) => ({ ...d, manCards: e.target.checked }))}
            className="h-5 w-5 accent-marigold"
          />
          <span className="text-sm">
            <b>Man cards</b>: play with the 3 printed jokers (159 cards)
          </span>
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SCORE_FIELDS.map((f) => (
            <label key={f.label} className="flex items-center justify-between gap-2 rounded-lg bg-cream/5 px-3 py-2 text-sm">
              <span className="text-cream/80">{f.label}</span>
              <input
                type="number"
                min={0}
                max={1000}
                disabled={!editable}
                value={get(f.path)}
                onChange={(e) => set(f.path, Number(e.target.value))}
                className="w-14 rounded bg-felt-800 px-1 py-1 text-center font-bold text-marigold disabled:bg-transparent"
              />
            </label>
          ))}
        </div>
        {editable ? (
          <button disabled={!dirty || room.busy} onClick={() => room.act({ type: "settings", settings: draft })} className="rounded-xl bg-marigold px-5 py-2.5 font-bold text-ink disabled:opacity-40">
            Save rules
          </button>
        ) : (
          <p className="text-sm text-cream/60">Only the host can change the rules.</p>
        )}
      </div>
    </motion.section>
  );
}
