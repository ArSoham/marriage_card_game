"use client";

import { AnimatePresence, motion } from "framer-motion";
import { History, Send, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CardId } from "@/lib/game/cards";
import { maalCounts } from "@/lib/game/groups";
import type { Meld } from "@/lib/game/melds";
import { tunnelaValue } from "@/lib/game/scoring";
import type { Move, Scoring } from "@/lib/game/types";
import type { RoomView } from "@/lib/game/view";
import { EMOJIS, SLANGS, STICKERS } from "@/lib/stickers";
import { play, setSound, useSoundOn } from "@/lib/client/sound";
import { Avatar } from "./Avatar";
import { CardBack, PlayingCard, ROLE_STYLE } from "./PlayingCard";
import { StickerFace } from "./StickerFace";

const KINDS = ["tiplu", "poplu", "jhiplu", "joker"] as const;

// Maal, only for a player who has seen the Tiplu: the Tiplu itself, what you hold, and your points.
export function MaalSection({ view, toWin }: { view: RoomView; toWin: number | null }) {
  const me = view.me!;
  const tiplu = view.game?.tiplu ?? null;
  const mine = useMemo(() => [...me.hand, ...view.seats[me.seat].shown.flatMap((m) => m.cards)], [me.hand, me.seat, view.seats]);
  const counts = useMemo(() => maalCounts(mine, tiplu), [mine, tiplu]);
  if (!tiplu) return null;
  const points = (me.maal?.points ?? 0) + (me.maal?.tunnelaPoints ?? 0);
  return (
    <motion.div
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="flex min-w-0 items-center gap-1.5 rounded-full border border-amber-300/70 bg-black/55 py-0.5 pl-1 pr-2 shadow-[0_0_16px_rgba(245,179,1,0.3)]"
    >
      <span className="font-display text-[10px] font-extrabold uppercase tracking-widest text-amber-300">Maal</span>
      <div className="[--mini-h:34px]">
        <PlayingCard id={tiplu} tiplu={tiplu} size="mini" />
      </div>
      <div className="flex min-w-0 items-center gap-0.5 overflow-hidden">
        {KINDS.map((k) => (
          <motion.span
            key={`${k}-${counts[k]}`}
            initial={{ scale: 1.5 }}
            animate={{ scale: 1 }}
            className={`flex items-center gap-0.5 rounded-full px-1.5 text-[10px] font-extrabold leading-4 text-white ${counts[k] ? "" : "opacity-35"}`}
            style={{ background: ROLE_STYLE[k].color }}
            title={ROLE_STYLE[k].name}
          >
            <span className="max-sm:hidden">{ROLE_STYLE[k].name}</span>
            <span className="sm:hidden">{ROLE_STYLE[k].tag}</span> {counts[k]}
          </motion.span>
        ))}
      </div>
      <span className="shrink-0 font-display text-sm font-extrabold text-amber-300">{points} pts</span>
      {toWin !== null && <span className={`shrink-0 text-[10px] font-bold ${toWin === 0 ? "text-emerald-300" : "text-white/70"}`}>{toWin === 0 ? "· finish!" : `· ${toWin} to win`}</span>}
    </motion.div>
  );
}

// Tunnela points a player earns for tunnelas exposed at the start (paid once they have seen).
export function tunnelaBonus(shown: Meld[], tiplu: CardId | null, s: Scoring) {
  return shown.filter((m) => m.exposed && m.kind === "tunnela").reduce((a, m) => a + tunnelaValue(m, tiplu, s), 0);
}

export function TunnelaBadge({ points, seen }: { points: number; seen: boolean }) {
  if (!points) return null;
  return (
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      title={seen ? "Tunnela points" : "Tunnela points: paid once this player sees the Maal"}
      className={`rounded-full px-1.5 text-[10px] font-extrabold ${seen ? "bg-emerald-400 text-ink" : "border border-dashed border-emerald-300 text-emerald-200"}`}
    >
      Tunnela +{points}
    </motion.span>
  );
}

const verb = (m: Move) =>
  ({
    drew: "drew from the deck",
    picked: "picked up",
    threw: "threw",
    showed: m.count === 7 ? "showed 7 dublees and saw the Maal" : "showed 3 sequences and saw the Maal",
    exposed: `exposed ${m.count ?? 1} tunnela${(m.count ?? 1) > 1 ? "s" : ""}`,
    tiplu: "picked the Tiplu",
    won: "went out by throwing",
    auto: "was away, auto-threw",
    deal: "dealt the cards",
  })[m.type];

function MoveLine({ m, view, small }: { m: Move; view: RoomView; small?: boolean }) {
  const s = view.seats.find((x) => x.playerId === m.playerId);
  const meId = view.seats[view.me!.seat].playerId;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Avatar id={s?.avatar ?? "tiger"} size={small ? 20 : 26} />
      <span className={`min-w-0 truncate ${small ? "text-[11px]" : "text-sm"}`}>
        <b className={m.type === "won" ? "text-amber-300" : ""}>{m.playerId === meId ? "You" : (s?.nickname ?? "Someone")}</b> {verb(m)}
      </span>
      {(m.card || m.type === "drew") && (
        <div className={`shrink-0 ${small ? "[--mini-h:26px]" : "[--mini-h:40px]"}`}>
          {m.card && m.type !== "exposed" ? <PlayingCard id={m.card} size="mini" /> : m.type === "drew" ? <CardBack size="mini" /> : null}
        </div>
      )}
    </div>
  );
}

// Top-right: the latest move, tap to open every move of the round with the cards that were played.
export function MoveHistory({ view }: { view: RoomView }) {
  const [open, setOpen] = useState(false);
  const moves = view.moves;
  const last = moves[moves.length - 1];
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 max-w-[min(34vw,260px)] items-center gap-1.5 rounded-full border border-amber-200/30 bg-black/45 pl-2 pr-1.5 text-amber-50"
        aria-label="Move history"
      >
        <History className="h-4 w-4 shrink-0 text-amber-300" />
        {last ? (
          <AnimatePresence mode="popLayout">
            <motion.div key={last.id} initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="min-w-0 max-sm:hidden short:hidden">
              <MoveLine m={last} view={view} small />
            </motion.div>
          </AnimatePresence>
        ) : (
          <span className="text-xs">Moves</span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              className="absolute right-0 top-11 z-[71] flex max-h-[70dvh] w-[min(86vw,340px)] flex-col overflow-hidden rounded-2xl border border-amber-200/30 bg-[#0b2a1d]/95 shadow-2xl backdrop-blur"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                <span className="font-display text-sm font-extrabold uppercase tracking-widest text-amber-300">Move history</span>
                <button onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-white/10" aria-label="Close history">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="no-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
                {moves.length === 0 && <p className="py-4 text-center text-sm text-white/50">No moves yet.</p>}
                {[...moves].reverse().map((m, i) => (
                  <div key={m.id} className={`rounded-xl px-2 py-1 ${i === 0 ? "bg-amber-300/15" : "bg-white/5"}`}>
                    <MoveLine m={m} view={view} />
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

type FunTab = "slang" | "emoji" | "chat";

// One fun panel: Nepali slang shout-outs, emoji bursts and stickers, and free chat.
export function FunPanel({ view, onReact, onChat, onClose }: { view: RoomView; onReact: (kind: string) => void; onChat: (text: string) => Promise<boolean>; onClose: () => void }) {
  const [tab, setTab] = useState<FunTab>("slang");
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const soundOn = useSoundOn();
  const myId = view.seats[view.me!.seat].playerId;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [view.chat.length, tab]);
  const send = (kind: string) => {
    onReact(kind);
    onClose();
  };
  const sendText = async () => {
    if (text.trim() && (await onChat(text))) setText("");
  };
  const tabs: [FunTab, string][] = [
    ["slang", "🔥 Slang"],
    ["emoji", "😂 Emoji"],
    ["chat", "💬 Chat"],
  ];
  return (
    <motion.aside
      initial={{ x: "105%", rotate: 2 }}
      animate={{ x: 0, rotate: 0 }}
      exit={{ x: "105%" }}
      transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="fixed bottom-2 right-2 top-12 z-[66] flex w-[min(92vw,360px)] flex-col overflow-hidden rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#3b0d4f] via-[#1e0b3a] to-[#0b2a1d] shadow-2xl"
    >
      <div className="flex items-center gap-1 p-1.5">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 rounded-full py-1.5 font-display text-sm font-extrabold transition ${tab === id ? "bg-amber-400 text-ink shadow-[0_3px_0_#92400e]" : "text-white/75 hover:bg-white/10"}`}
          >
            {label}
          </button>
        ))}
        <button onClick={() => setSound(!soundOn)} className="rounded-full p-1.5 hover:bg-white/10" aria-label={soundOn ? "Mute sounds" : "Turn sounds on"}>
          {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
        <button onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "slang" && (
        <div className="no-scrollbar grid min-h-0 flex-1 grid-cols-2 gap-1.5 overflow-y-auto p-2">
          {SLANGS.map((s, i) => (
            <motion.button
              key={s.roman}
              whileTap={{ scale: 0.9, rotate: -4 }}
              whileHover={{ scale: 1.04 }}
              onClick={() => send(`slang:${i}`)}
              className="flex flex-col items-start rounded-2xl border border-white/10 bg-white/10 px-2 py-1.5 text-left hover:bg-white/20"
              style={{ transform: `rotate(${((i % 3) - 1) * 1.2}deg)` }}
            >
              <span className="text-base font-bold leading-tight text-amber-200">
                {s.emoji} {s.deva}
              </span>
              <span className="text-[11px] font-bold text-white/70">{s.roman}</span>
            </motion.button>
          ))}
        </div>
      )}

      {tab === "emoji" && (
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2">
          <div className="grid grid-cols-4 gap-1.5">
            {EMOJIS.map((e, i) => (
              <motion.button key={e} whileTap={{ scale: 0.7, rotate: 20 }} whileHover={{ scale: 1.2 }} onClick={() => send(`emoji:${i}`)} className="grid aspect-square place-items-center rounded-2xl bg-white/10 text-3xl">
                {e}
              </motion.button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1">
            {STICKERS.map((s) => (
              <motion.button key={s.id} whileTap={{ scale: 0.85 }} onClick={() => send(s.id)} className="flex flex-col items-center rounded-xl p-1 hover:bg-white/10">
                <StickerFace face={s.face} size={34} />
                <span className="text-center text-[9px] font-bold leading-tight">{s.text}</span>
              </motion.button>
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] text-white/50">Tip: tap a friend&apos;s face to throw a tomato 🍅</p>
        </div>
      )}

      {tab === "chat" && (
        <>
          <div ref={list} className="no-scrollbar min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2 text-sm">
            {view.chat.length === 0 && <p className="py-6 text-center text-white/50">No messages yet. Say namaste!</p>}
            {view.chat.map((m) => {
              const s = view.seats.find((x) => x.playerId === m.playerId);
              const mine = m.playerId === myId;
              return (
                <div key={m.id} className={`flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
                  <Avatar id={s?.avatar ?? "tiger"} size={22} />
                  <div className={`max-w-[80%] rounded-2xl px-2.5 py-1 ${mine ? "bg-amber-300 text-ink" : "bg-white/10"}`}>
                    {!mine && <div className="text-[10px] font-bold text-amber-200/80">{s?.nickname ?? "Left"}</div>}
                    <div className="break-words">{m.text}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendText();
            }}
            className="flex gap-1.5 border-t border-white/10 p-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={120}
              placeholder="Type a message…"
              enterKeyHint="send"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm focus:border-amber-300 focus:outline-none"
            />
            <button className="grid w-10 place-items-center rounded-xl bg-amber-400 text-ink" aria-label="Send">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </>
      )}
    </motion.aside>
  );
}

export interface Toast {
  id: number;
  text: string;
  tone?: "gold" | "red" | "plain";
}

// Short notices about the table: people joining, dropping off and coming back.
export function useSeatToasts(view: RoomView, push: (t: Omit<Toast, "id">) => void) {
  const prev = useRef<Map<string, { online: boolean; nickname: string }> | null>(null);
  useEffect(() => {
    const now = new Map(view.seats.map((s) => [s.playerId, { online: s.online, nickname: s.nickname }]));
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    for (const [id, s] of now) {
      const b = before.get(id);
      if (!b) push({ text: `${s.nickname} joined the table`, tone: "gold" });
      else if (b.online && !s.online) push({ text: `${s.nickname} disconnected`, tone: "red" });
      else if (!b.online && s.online) push({ text: `${s.nickname} is back`, tone: "plain" });
    }
    for (const [id, b] of before) if (!now.has(id)) push({ text: `${b.nickname} left`, tone: "red" });
  }, [view.seats, push]);
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed left-1/2 top-12 z-[85] flex -translate-x-1/2 flex-col items-center gap-1">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ y: -12, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -12, opacity: 0 }}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold shadow-lg ${
              t.tone === "red" ? "bg-rose-600 text-white" : t.tone === "gold" ? "bg-amber-400 text-ink" : "bg-black/70 text-white"
            }`}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// Unread chat count plus a short-lived bubble for each new message.
export function useChatFeed(view: RoomView, open: boolean) {
  const myId = view.seats[view.me!.seat].playerId;
  const lastId = view.chat[view.chat.length - 1]?.id ?? 0;
  const [readId, setReadId] = useState(lastId);
  const [bubbles, setBubbles] = useState<{ id: number; playerId: string; text: string; at: number }[]>([]);
  const seen = useRef(lastId);
  useEffect(() => {
    const fresh = view.chat.filter((m) => m.id > seen.current);
    seen.current = Math.max(seen.current, lastId);
    if (!fresh.length) return;
    if (fresh.some((m) => m.playerId !== myId)) play("chat");
    setBubbles((b) => [...b.filter((x) => Date.now() - x.at < 4000), ...fresh.map((m) => ({ ...m, at: Date.now() }))]);
  }, [view.chat, lastId, myId]);
  useEffect(() => {
    if (open) setReadId(lastId);
  }, [open, lastId]);
  useEffect(() => {
    const t = setInterval(() => setBubbles((b) => (b.some((x) => Date.now() - x.at >= 4000) ? b.filter((x) => Date.now() - x.at < 4000) : b)), 1000);
    return () => clearInterval(t);
  }, []);
  const unread = view.chat.filter((m) => m.id > readId && m.playerId !== myId).length;
  return { unread, bubbles };
}
