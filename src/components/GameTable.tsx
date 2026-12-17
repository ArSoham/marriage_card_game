"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownAZ, ArrowLeft, Eye, Hand as HandIcon, Layers, Maximize2, Minimize2, Smile, Sparkles, Trophy, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardId, cardLabel } from "@/lib/game/cards";
import { findTriples, openingKind } from "@/lib/game/melds";
import type { RoomView, SeatView } from "@/lib/game/view";
import type { useRoom } from "@/lib/client/useRoom";
import { Avatar, Watermark } from "./Avatar";
import { Hand, sortCards, useHandOrder } from "./Hand";
import {
  fullscreenSupported,
  InfoSheet,
  ReactionBubble,
  ResultModal,
  RotateOverlay,
  StickerPanel,
  TipluPicker,
  TipluReveal,
  toggleFullscreen,
  usePortrait,
} from "./Overlays";
import { CardBack, MeldChip, PlayingCard } from "./PlayingCard";

type Room = ReturnType<typeof useRoom>;
type Pos = { x: number; y: number };

// Opponent positions around the oval (percent of the table area), in turn order after me.
const LAYOUTS: Record<number, Pos[]> = {
  1: [{ x: 50, y: 3 }],
  2: [{ x: 24, y: 3 }, { x: 76, y: 3 }],
  3: [{ x: 9, y: 30 }, { x: 50, y: 3 }, { x: 91, y: 30 }],
  4: [{ x: 9, y: 32 }, { x: 30, y: 3 }, { x: 70, y: 3 }, { x: 91, y: 32 }],
};
const ME_POS: Pos = { x: 50, y: 110 };
const STOCK_POS: Pos = { x: 44, y: 54 };
const DISCARD_POS: Pos = { x: 56, y: 54 };

export function GameTable({ room, view }: { room: Room; view: RoomView }) {
  const me = view.me!;
  const g = view.game;
  const n = view.seats.length;
  const mySeat = view.seats[me.seat];
  const isHost = view.hostId === mySeat.playerId;
  const myTurn = !!g && view.status === "playing" && g.turn === me.seat;
  const [selected, setSelected] = useState<CardId[]>([]);
  const [order, setOrder] = useHandOrder(`vandol.order.${view.code}.${view.round}`, me.hand);
  const [stickers, setStickers] = useState(false);
  const [info, setInfo] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [reveal, setReveal] = useState<CardId | null>(null);
  const [isFull, setIsFull] = useState(false);
  const portrait = usePortrait();

  const others = useMemo(() => {
    const layout = LAYOUTS[n - 1] ?? [];
    return Array.from({ length: n - 1 }, (_, i) => {
      const seat = (me.seat + 1 + i) % n;
      return { seat, s: view.seats[seat], pos: layout[i] };
    });
  }, [n, me.seat, view.seats]);
  const posOf = (seat: number): Pos => (seat === me.seat ? ME_POS : others.find((o) => o.seat === seat)?.pos ?? STOCK_POS);

  useEffect(() => setSelected((sel) => sel.filter((c) => me.hand.includes(c))), [me.hand]);

  // Show the Maal once, the moment this player first sees the Tiplu.
  const prevTiplu = useRef<CardId | null>(g?.tiplu ?? null);
  useEffect(() => {
    if (g?.tiplu && !prevTiplu.current) setReveal(g.tiplu);
    prevTiplu.current = g?.tiplu ?? null;
  }, [g?.tiplu]);

  useEffect(() => {
    if (myTurn && g?.phase === "draw") navigator.vibrate?.(40);
  }, [myTurn, g?.phase]);

  useEffect(() => {
    const on = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Cards flying between the piles and other players.
  const [flights, setFlights] = useState<{ id: number; from: Pos; to: Pos; card?: CardId }[]>([]);
  const lastSeq = useRef(g?.event.seq ?? 0);
  useEffect(() => {
    const ev = g?.event;
    if (!ev || ev.seq === lastSeq.current) return;
    lastSeq.current = ev.seq;
    if (ev.seat === me.seat) return;
    const to = posOf(ev.seat);
    let f: { from: Pos; to: Pos; card?: CardId } | null = null;
    if (ev.type === "drawStock") f = { from: STOCK_POS, to };
    if (ev.type === "drawDiscard") f = { from: DISCARD_POS, to, card: ev.card };
    if (!f) return;
    const id = ev.seq;
    setFlights((cur) => [...cur, { id, ...f! }]);
    setTimeout(() => setFlights((cur) => cur.filter((x) => x.id !== id)), 650);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.event.seq]);

  const latestReaction = (playerId: string) => {
    const list = room.reactions.filter((r) => r.playerId === playerId && Date.now() - r.at < 3500);
    return list[list.length - 1];
  };

  const toggle = (c: CardId) => setSelected((sel) => (sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]));
  const run = async (a: Parameters<Room["act"]>[0]) => {
    if (await room.act(a)) setSelected([]);
  };

  const hasTunnela = useMemo(() => !!findTriples(me.hand, 1, (t) => (openingKind(t) === "tunnela" ? "tunnela" : null)), [me.hand]);
  const turnSeat = g ? view.seats[g.turn] : null;
  const discardOrigin = g && g.event.type !== "drawDiscard" && g.event.seat !== me.seat ? posOf(g.event.seat) : ME_POS;
  const canDraw = myTurn && g?.phase === "draw" && !room.busy;
  const lastLog = view.log[view.log.length - 1];

  return (
    <div className="game-root relative flex flex-col bg-felt-900">
      <Watermark />

      {/* Top bar */}
      <header className="relative z-30 flex h-11 shrink-0 items-center gap-1.5 px-2">
        <Link href="/" className="grid h-9 w-9 place-items-center rounded-full bg-cream/10" aria-label="Home (your seat stays saved)">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex items-center gap-2 rounded-full bg-black/25 px-3 py-1 text-sm">
          <span className="font-display font-bold tracking-widest text-marigold">{view.code}</span>
          <span className="text-cream/60">R{view.round}</span>
          <span className="hidden capitalize text-cream/80 sm:inline">{view.settings.mode}</span>
          {room.live ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-cream/40" />}
        </div>
        <div className="hidden min-w-0 flex-1 truncate text-center text-xs text-cream/60 md:block">{lastLog}</div>
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={() => setInfo(true)} className="flex h-9 items-center gap-1 rounded-full bg-cream/10 px-3 text-sm font-bold" aria-label="Scores and rules">
            <Trophy className="h-4 w-4 text-marigold" />
            <span>{mySeat.score > 0 ? `+${mySeat.score}` : mySeat.score}</span>
          </button>
          <button onClick={() => setStickers((v) => !v)} className="grid h-9 w-9 place-items-center rounded-full bg-marigold text-ink" aria-label="Stickers">
            <Smile className="h-5 w-5" />
          </button>
          {fullscreenSupported() && (
            <button onClick={toggleFullscreen} className="grid h-9 w-9 place-items-center rounded-full bg-cream/10" aria-label="Fullscreen">
              {isFull ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          )}
        </div>
        <AnimatePresence>{stickers && <StickerPanel onSend={room.react} onClose={() => setStickers(false)} />}</AnimatePresence>
      </header>

      {/* Table */}
      <section className="relative z-10 min-h-0 flex-1">
        <div className="absolute inset-x-[3%] inset-y-[6%] rounded-[50%] border-[6px] border-[#6b4423] shadow-[inset_0_0_40px_rgba(0,0,0,0.45),0_6px_24px_rgba(0,0,0,0.5)] felt sm:border-[10px]" />
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="-mt-[14%] font-display text-[min(5vw,34px)] font-extrabold uppercase tracking-[0.3em] text-white/[0.07]">{view.settings.mode}</div>
        </div>

        {others.map(({ seat, s, pos }) => (
          <Opponent key={s.playerId} s={s} pos={pos} active={g?.turn === seat} tiplu={g?.tiplu ?? null} reaction={latestReaction(s.playerId)} />
        ))}

        {/* Center piles */}
        {g && (
          <div className="absolute left-1/2 top-[54%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
            <div className="flex items-end gap-[3vw]">
              <button disabled={!canDraw} onClick={() => run({ type: "drawStock" })} className="relative" aria-label="Draw from stock">
                {g.tipluChosen && (
                  <div className="absolute left-1/2 top-1/2 -translate-x-[85%] -translate-y-1/2 rotate-90">
                    {g.tiplu ? <PlayingCard id={g.tiplu} tiplu={g.tiplu} size="mini" /> : <CardBack size="mini" />}
                  </div>
                )}
                <div className="relative [--card-h:var(--mini-h)]">
                  <CardBack className="absolute left-[3px] top-[-3px]" />
                  <CardBack className="absolute left-[1.5px] top-[-1.5px]" />
                  <motion.div animate={canDraw ? { y: [0, -4, 0] } : { y: 0 }} transition={{ repeat: canDraw ? Infinity : 0, duration: 1.2 }}>
                    <CardBack className={canDraw ? "ring-4 ring-marigold" : ""} />
                  </motion.div>
                </div>
                <span className="absolute -bottom-1 -right-2 rounded-full bg-black/70 px-1.5 text-[10px] font-bold">{g.stockCount}</span>
              </button>
              <button
                disabled={!canDraw || !g.discardTop}
                onClick={() => run({ type: "drawDiscard" })}
                className="relative [--card-h:var(--mini-h)]"
                aria-label="Pick from discard pile"
              >
                {g.discardTop ? (
                  <AnimatePresence mode="popLayout">
                    <motion.div
                      key={g.discardTop + g.discardCount}
                      initial={{ x: `${(discardOrigin.x - DISCARD_POS.x) * 4}%`, y: `${(discardOrigin.y - DISCARD_POS.y) * 4}%`, rotate: -20, opacity: 0.4 }}
                      animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 260, damping: 24 }}
                    >
                      <PlayingCard id={g.discardTop} tiplu={g.tiplu} size="mini" className={canDraw ? "ring-4 ring-marigold" : ""} />
                    </motion.div>
                  </AnimatePresence>
                ) : (
                  <div className="rounded-lg border-2 border-dashed border-cream/30" style={{ height: "var(--mini-h)", width: "calc(var(--mini-h) * 0.7)" }} />
                )}
                <span className="absolute -bottom-1 -right-2 rounded-full bg-black/70 px-1.5 text-[10px] font-bold">{g.discardCount}</span>
              </button>
            </div>
            <motion.div key={g.turn} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-full bg-black/35 px-3 py-0.5 text-center text-xs font-bold sm:text-sm">
              {view.status === "roundEnd" ? "Round over" : myTurn ? <span className="text-marigold">Timro palo! {g.phase === "draw" ? "Card tana" : g.phase === "discard" ? "Ek card fala" : "Tiplu chhana"}</span> : `${turnSeat?.nickname} ko palo…`}
            </motion.div>
            {!myTurn && view.status === "playing" && turnSeat && !turnSeat.online && (
              <button onClick={() => run({ type: "autoPlay" })} disabled={room.busy} className="rounded-full bg-cream/15 px-3 py-1 text-xs font-bold">
                {turnSeat.nickname} away: auto-play turn
              </button>
            )}
          </div>
        )}

        {flights.map((f) => (
          <motion.div
            key={f.id}
            className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            initial={{ left: `${f.from.x}%`, top: `${f.from.y}%`, scale: 1, opacity: 1 }}
            animate={{ left: `${f.to.x}%`, top: `${f.to.y + 8}%`, scale: 0.6, opacity: 0.2 }}
            transition={{ duration: 0.55, ease: "easeInOut" }}
          >
            {f.card ? <PlayingCard id={f.card} size="mini" /> : <CardBack size="mini" />}
          </motion.div>
        ))}

        {/* Me: avatar, maal and shown melds */}
        <div className="absolute bottom-1 left-2 z-20 flex items-end gap-2">
          <div className="relative">
            <ReactionBubble reaction={latestReaction(mySeat.playerId)} />
            <Avatar id={mySeat.avatar} size="var(--avatar)" ring={myTurn ? "ring-4 ring-marigold animate-pulse" : ""} />
          </div>
          <div className="flex flex-col gap-0.5 pb-0.5">
            <span className="max-w-[110px] truncate text-xs font-bold">{mySeat.nickname}</span>
            {me.maal ? (
              <button onClick={() => setInfo(true)} className="rounded-md bg-marigold px-1.5 text-xs font-extrabold text-ink">
                Maal {me.maal.points}
              </button>
            ) : (
              <span className={`text-[10px] font-bold uppercase ${me.seen ? "text-emerald-300" : "text-cream/50"}`}>{me.seen ? "Seen" : "Unseen"}</span>
            )}
          </div>
        </div>
        {mySeat.shown.length > 0 && (
          <div className="absolute bottom-1 left-1/2 z-20 flex max-w-[48%] -translate-x-1/2 flex-wrap justify-center gap-1">
            {mySeat.shown.map((m, i) => (
              <MeldChip key={i} cards={m.cards} tiplu={g?.tiplu} exposed={m.exposed} />
            ))}
          </div>
        )}

        {/* Actions */}
        {view.status === "playing" && g && (
          <div className="absolute bottom-1 right-2 z-20 flex flex-col items-end gap-1.5">
            {me.canExpose && hasTunnela && (
              <ActionButton onClick={() => run({ type: "expose", cards: selected.length ? selected : undefined })} disabled={room.busy} tone="cream">
                <Layers className="h-4 w-4" /> Expose Tunnela
              </ActionButton>
            )}
            {myTurn && g.phase === "discard" && (
              <>
                {!me.seen && (
                  <ActionButton onClick={() => run({ type: "show", cards: selected.length ? selected : undefined })} disabled={room.busy} tone="cream">
                    <Eye className="h-4 w-4" /> Show{selected.length ? ` (${selected.length})` : ""}
                  </ActionButton>
                )}
                {me.seen && (
                  <ActionButton onClick={() => run({ type: "finish", discard: selected.length === 1 ? selected[0] : undefined })} disabled={room.busy} tone="green">
                    <Sparkles className="h-4 w-4" /> Finish
                  </ActionButton>
                )}
                <ActionButton onClick={() => run({ type: "discard", card: selected[0] })} disabled={room.busy || selected.length !== 1} tone="gold">
                  <HandIcon className="h-4 w-4" /> Discard {selected.length === 1 ? cardLabel(selected[0]) : ""}
                </ActionButton>
              </>
            )}
            {myTurn && g.phase === "draw" && (
              <div className="flex gap-1.5">
                <ActionButton onClick={() => run({ type: "drawStock" })} disabled={room.busy} tone="gold">
                  Draw
                </ActionButton>
                {g.discardTop && (
                  <ActionButton onClick={() => run({ type: "drawDiscard" })} disabled={room.busy} tone="cream">
                    Pick {cardLabel(g.discardTop)}
                  </ActionButton>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Hand */}
      <section className="relative z-20 shrink-0" style={{ height: "calc(var(--card-h) + 22px)" }}>
        <div className="absolute -top-0 left-1 z-30 flex flex-col gap-1">
          <button onClick={() => setOrder(sortCards(order, "suit"))} className="rounded-md bg-black/40 px-1.5 py-1 text-[10px] font-bold" aria-label="Sort by suit">
            ♠♥
          </button>
          <button onClick={() => setOrder(sortCards(order, "rank"))} className="grid place-items-center rounded-md bg-black/40 px-1.5 py-1" aria-label="Sort by rank">
            <ArrowDownAZ className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="absolute inset-y-0 left-9 right-1">
          <Hand order={order} setOrder={setOrder} selected={selected} toggle={toggle} tiplu={g?.tiplu ?? null} locked={me.pickedFromDiscard} glow={myTurn} />
        </div>
      </section>

      <AnimatePresence>
        {room.error && (
          <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }} className="fixed left-1/2 top-12 z-[90] max-w-[90vw] -translate-x-1/2 rounded-xl bg-sindoor px-4 py-2 text-center text-sm font-bold shadow-xl">
            {room.error}
          </motion.div>
        )}
      </AnimatePresence>

      {myTurn && g?.phase === "pickTiplu" && <TipluPicker count={g.stockCount} busy={room.busy} onPick={(i) => run({ type: "pickTiplu", index: i })} />}
      <AnimatePresence>{reveal && view.status === "playing" && <TipluReveal tiplu={reveal} onClose={() => setReveal(null)} />}</AnimatePresence>
      <AnimatePresence>{info && <InfoSheet view={view} onClose={() => setInfo(false)} />}</AnimatePresence>
      {view.status === "roundEnd" && view.result && (
        <ResultModal view={view} isHost={isHost} busy={room.busy} onNext={() => run({ type: "nextRound" })} onLobby={() => run({ type: "toLobby" })} />
      )}
      {portrait && !rotateDismissed && <RotateOverlay onDismiss={() => setRotateDismissed(true)} />}
    </div>
  );
}

function ActionButton({ children, onClick, disabled, tone }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; tone: "gold" | "cream" | "green" }) {
  const cls =
    tone === "gold"
      ? "bg-marigold text-ink shadow-[0_3px_0_var(--color-marigold-dark)]"
      : tone === "green"
        ? "bg-emerald-500 text-ink shadow-[0_3px_0_#047857]"
        : "bg-cream text-ink shadow-[0_3px_0_#b8ab8a]";
  return (
    <motion.button
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 font-display text-sm font-extrabold uppercase disabled:opacity-40 sm:text-base ${cls}`}
    >
      {children}
    </motion.button>
  );
}

function Opponent({ s, pos, active, tiplu, reaction }: { s: SeatView; pos: Pos; active: boolean; tiplu: CardId | null; reaction?: { id: number; kind: string } }) {
  const edge = pos.x < 20 ? "left" : pos.x > 80 ? "right" : "center";
  const top = edge === "center";
  const style: React.CSSProperties =
    edge === "left" ? { left: "0.5%", top: `${pos.y}%` } : edge === "right" ? { right: "0.5%", top: `${pos.y}%` } : { left: `${pos.x}%`, top: `${pos.y}%`, transform: "translateX(-50%)" };
  return (
    <div className={`absolute z-20 flex gap-1 ${top ? "w-[clamp(150px,30vw,300px)] flex-row items-start" : "w-[clamp(96px,17vw,170px)] flex-col items-center"}`} style={style}>
      <div className="relative shrink-0">
        <ReactionBubble reaction={reaction} below={pos.y < 10} />
        <motion.div animate={active ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ repeat: active ? Infinity : 0, duration: 1.2 }}>
          <Avatar id={s.avatar} size="var(--avatar)" ring={active ? "ring-4 ring-marigold" : ""} />
        </motion.div>
        <span className={`absolute -right-0.5 bottom-0 h-3 w-3 rounded-full border-2 border-felt-900 ${s.online ? "bg-emerald-400" : "bg-red-400"}`} title={s.online ? "Online" : "Offline"} />
        {s.cardCount !== null && (
          <span className="absolute -left-3 top-0 flex items-center gap-0.5 rounded-md bg-black/70 px-1 text-[10px] font-bold">🂠 {s.cardCount}</span>
        )}
      </div>
      <div className={`flex min-w-0 flex-col gap-0.5 ${top ? "items-start" : "items-center"} max-w-full`}>
        <div className={`max-w-full truncate rounded-md px-1.5 text-xs font-bold ${active ? "bg-marigold text-ink" : "bg-black/40"}`}>{s.nickname}</div>
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase">
          <span className={s.seen ? "text-emerald-300" : "text-cream/50"}>{s.seen ? (s.seen === "dublees" ? "Seen · Dublee" : "Seen") : "Unseen"}</span>
          {!s.online && <span className="text-red-300">· away</span>}
        </div>
        {s.shown.length > 0 && (
          <div className={`flex max-w-full flex-wrap gap-0.5 [&>div]:text-[9px] ${top ? "justify-start" : "justify-center"}`}>
            {s.shown.map((m, i) => (
              <MeldChip key={i} cards={m.cards} tiplu={tiplu} exposed={m.exposed} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
