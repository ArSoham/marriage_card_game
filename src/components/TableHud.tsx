"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Lock, Send, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardId, isRed, parseCard, RANK_LABEL, SUIT_SYMBOL } from "@/lib/game/cards";
import { maalCounts, type MaalCounts } from "@/lib/game/groups";
import { findDublees, findTriples, openingKind } from "@/lib/game/melds";
import type { RoomView } from "@/lib/game/view";
import { QUICK_CHATS } from "@/lib/stickers";
import { play } from "@/lib/client/sound";
import { Avatar } from "./Avatar";
import { ROLE_STYLE } from "./PlayingCard";

const ORDER: (keyof MaalCounts)[] = ["tiplu", "poplu", "jhiplu", "alter", "joker", "man"];

export function CardText({ id, className = "" }: { id: CardId; className?: string }) {
  const c = parseCard(id);
  if (c.suit === "M") return <span className={`text-rose-600 ${className}`}>Man</span>;
  return (
    <span className={`${isRed(c.suit) ? "text-[#c4161c]" : "text-[#151515]"} ${className}`}>
      {RANK_LABEL[c.rank]}
      {SUIT_SYMBOL[c.suit]}
    </span>
  );
}

// Maal at a glance in the top bar: the Tiplu and how many of each special card you hold.
export function MaalStrip({ view, onOpen }: { view: RoomView; onOpen: () => void }) {
  const me = view.me!;
  const g = view.game;
  const mine = useMemo(() => [...me.hand, ...view.seats[me.seat].shown.flatMap((m) => m.cards)], [me.hand, me.seat, view.seats]);
  const tiplu = g?.tiplu ?? null;
  const counts = useMemo(() => maalCounts(mine, tiplu), [mine, tiplu]);
  const progress = useMemo(() => showProgress(me.hand, view.seats[me.seat].shown.filter((m) => m.exposed).length), [me.hand, me.seat, view.seats]);

  if (!tiplu)
    return (
      <button onClick={onOpen} className="flex min-w-0 items-center gap-1.5 rounded-full border border-amber-200/30 bg-black/40 px-2 py-1 text-[11px] font-bold text-amber-100/90">
        <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
        <span className="truncate">
          Maal hidden · Pure <b className="text-amber-300">{progress.pure}/3</b> · Dublee <b className="text-amber-300">{progress.dublees}/7</b>
          {counts.man > 0 && <> · Man {counts.man}</>}
        </span>
      </button>
    );

  return (
    <motion.button
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      onClick={onOpen}
      className="flex min-w-0 items-center gap-1 rounded-full border border-amber-300/60 bg-black/50 py-0.5 pl-0.5 pr-2 shadow-[0_0_14px_rgba(245,179,1,0.25)]"
      aria-label="Maal details"
    >
      <span className="rounded-full bg-white px-1.5 font-serif text-sm font-extrabold">
        <CardText id={tiplu} />
      </span>
      <span className="flex min-w-0 items-center gap-0.5 overflow-hidden">
        {ORDER.map((k) => (
          <motion.span
            key={`${k}-${counts[k]}`}
            initial={{ scale: 1.5 }}
            animate={{ scale: 1 }}
            className={`flex items-center gap-0.5 rounded-full px-1 text-[10px] font-extrabold leading-4 text-white ${counts[k] ? "" : "opacity-35"}`}
            style={{ background: ROLE_STYLE[k].color }}
            title={ROLE_STYLE[k].name}
          >
            {ROLE_STYLE[k].tag}
            <span>{counts[k]}</span>
          </motion.span>
        ))}
      </span>
      <span className="ml-0.5 shrink-0 font-display text-sm font-extrabold text-amber-300">{me.maal?.points ?? 0}</span>
    </motion.button>
  );
}

// How close an unseen player is to showing: pure sequences / tunnelas and dublees in hand.
export function showProgress(hand: CardId[], exposed: number) {
  let pure = exposed;
  for (let k = 3 - exposed; k > 0; k--)
    if (findTriples(hand, k, openingKind)) {
      pure += k;
      break;
    }
  let dublees = 0;
  for (let k = 7; k > 0; k--)
    if (findDublees(hand, k)) {
      dublees = k;
      break;
    }
  return { pure: Math.min(3, pure), dublees };
}

// Big Maal breakdown for the sheet: each special card type with its count.
export function MaalGrid({ view }: { view: RoomView }) {
  const me = view.me!;
  const tiplu = view.game?.tiplu ?? null;
  const counts = maalCounts([...me.hand, ...view.seats[me.seat].shown.flatMap((m) => m.cards)], tiplu);
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
      {ORDER.map((k) => (
        <div key={k} className="flex flex-col items-center rounded-xl border-2 bg-black/25 py-1.5" style={{ borderColor: ROLE_STYLE[k].color }}>
          <span className="grid h-6 w-6 place-items-center rounded-full text-xs font-extrabold text-white" style={{ background: ROLE_STYLE[k].color }}>
            {ROLE_STYLE[k].tag}
          </span>
          <span className="font-display text-2xl font-extrabold">{counts[k]}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/70">{ROLE_STYLE[k].name}</span>
        </div>
      ))}
    </div>
  );
}

export function ChatPanel({ view, onSend, onClose }: { view: RoomView; onSend: (text: string) => Promise<boolean>; onClose: () => void }) {
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const seat = (id: string) => view.seats.find((s) => s.playerId === id);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [view.chat.length]);
  const send = async (t: string) => {
    if (!t.trim()) return;
    if (await onSend(t)) setText("");
  };
  return (
    <motion.aside
      initial={{ x: "105%" }}
      animate={{ x: 0 }}
      exit={{ x: "105%" }}
      transition={{ type: "spring", stiffness: 320, damping: 32 }}
      className="fixed bottom-2 right-2 top-12 z-[66] flex w-[min(88vw,320px)] flex-col overflow-hidden rounded-2xl border border-amber-200/25 bg-[#0b2a1d]/95 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <span className="font-display text-sm font-extrabold uppercase tracking-widest text-amber-300">Table chat</span>
        <button onClick={onClose} className="rounded-full p-1 hover:bg-white/10" aria-label="Close chat">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div ref={list} className="no-scrollbar min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2 text-sm">
        {view.chat.length === 0 && <p className="py-6 text-center text-white/50">No messages yet. Say namaste!</p>}
        {view.chat.map((m) => {
          const s = seat(m.playerId);
          const mine = m.playerId === view.seats[view.me!.seat].playerId;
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
      <div className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-1">
        {QUICK_CHATS.map((q) => (
          <button key={q} onClick={() => send(q)} className="shrink-0 rounded-full bg-white/10 px-2 py-1 text-[11px] font-bold hover:bg-white/20">
            {q}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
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
