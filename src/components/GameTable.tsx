"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownAZ, ArrowLeft, Eye, Hand as HandIcon, Layers, Smile, Sparkles, Trophy, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardId, cardLabel } from "@/lib/game/cards";
import { cardsToWin } from "@/lib/game/hint";
import { findTriples, openingKind } from "@/lib/game/melds";
import type { RoomView, SeatView } from "@/lib/game/view";
import type { useRoom } from "@/lib/client/useRoom";
import { throwableOf } from "@/lib/stickers";
import { Avatar } from "./Avatar";
import { Hand, overElement, sortCards, useHandOrder } from "./Hand";
import { FullscreenButton, ReactionBubble, ResultModal, RotateOverlay, StickerPanel, TipluPicker, TipluReveal, usePortrait } from "./Overlays";
import { CardBack, MeldChip, PlayingCard } from "./PlayingCard";
import { FlyingThrow, type Pos, TableSheet, ThrowMenu } from "./TableExtras";

type Room = ReturnType<typeof useRoom>;

// Opponent positions around the oval (percent of the table area), in turn order after me.
const LAYOUTS: Record<number, Pos[]> = {
  1: [{ x: 50, y: 3 }],
  2: [{ x: 24, y: 3 }, { x: 76, y: 3 }],
  3: [{ x: 9, y: 30 }, { x: 50, y: 3 }, { x: 91, y: 30 }],
  4: [{ x: 9, y: 32 }, { x: 30, y: 3 }, { x: 70, y: 3 }, { x: 91, y: 32 }],
};
const ME_POS: Pos = { x: 50, y: 110 };
const ME_FACE: Pos = { x: 6, y: 88 };
const STOCK_POS: Pos = { x: 44, y: 54 };
const DISCARD_POS: Pos = { x: 56, y: 54 };

const TURN_LINES = ["Timro palo! 🔥", "Chal chal! 🚀", "Aba timi! 😎", "Khel ta! 🎲"];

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
  const [sheet, setSheet] = useState<null | "points" | "maal">(null);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [reveal, setReveal] = useState<CardId | null>(null);
  const [aimAt, setAimAt] = useState<number | null>(null);
  const [overDiscard, setOverDiscard] = useState(false);
  const [overHand, setOverHand] = useState(false);
  const [pending, setPending] = useState<CardId | null>(null);
  const portrait = usePortrait();

  const others = useMemo(() => {
    const layout = LAYOUTS[n - 1] ?? [];
    return Array.from({ length: n - 1 }, (_, i) => {
      const seat = (me.seat + 1 + i) % n;
      return { seat, s: view.seats[seat], pos: layout[i] };
    });
  }, [n, me.seat, view.seats]);
  const posOf = (seat: number): Pos => (seat === me.seat ? ME_POS : others.find((o) => o.seat === seat)?.pos ?? STOCK_POS);
  const facePos = (playerId: string): Pos => {
    if (playerId === mySeat.playerId) return ME_FACE;
    const o = others.find((x) => x.s.playerId === playerId);
    return o ? { x: o.pos.x < 20 ? 6 : o.pos.x > 80 ? 94 : o.pos.x - 4, y: o.pos.y + 9 } : STOCK_POS;
  };

  useEffect(() => setSelected((sel) => sel.filter((c) => me.hand.includes(c))), [me.hand]);
  useEffect(() => setPending((p) => (p && me.hand.includes(p) ? p : null)), [me.hand]);

  // Show the Maal once, the moment this player first sees the Tiplu.
  const prevTiplu = useRef<CardId | null>(g?.tiplu ?? null);
  useEffect(() => {
    if (g?.tiplu && !prevTiplu.current) setReveal(g.tiplu);
    prevTiplu.current = g?.tiplu ?? null;
  }, [g?.tiplu]);

  useEffect(() => {
    if (myTurn && g?.phase === "draw") navigator.vibrate?.(40);
  }, [myTurn, g?.phase]);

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
    const list = room.reactions.filter((r) => r.playerId === playerId && !throwableOf(r.kind) && Date.now() - r.at < 3500);
    return list[list.length - 1];
  };
  const throws = room.reactions.filter((r) => throwableOf(r.kind) && r.target && Date.now() - r.at < 3000);

  const toggle = (c: CardId) => setSelected((sel) => (sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]));
  const run = async (a: Parameters<Room["act"]>[0]) => {
    const ok = await room.act(a);
    if (ok) setSelected([]);
    return ok;
  };
  const discard = async (c: CardId) => {
    setPending(c);
    if (!(await run({ type: "discard", card: c }))) setPending(null);
  };

  const hasTunnela = useMemo(() => !!findTriples(me.hand, 1, (t) => (openingKind(t) === "tunnela" ? "tunnela" : null)), [me.hand]);
  const toWin = useMemo(
    () => (g?.tiplu && me.seen ? cardsToWin(me.hand, g.tiplu, me.seen, myTurn && g.phase === "discard" ? me.hand.length - 1 : me.hand.length) : null),
    [me.hand, me.seen, g?.tiplu, g?.phase, myTurn],
  );
  const turnSeat = g ? view.seats[g.turn] : null;
  const discardOrigin = g && g.event.type !== "drawDiscard" && g.event.seat !== me.seat ? posOf(g.event.seat) : ME_POS;
  const canDraw = myTurn && g?.phase === "draw" && !room.busy;
  const canDiscard = myTurn && g?.phase === "discard" && !room.busy;
  const lastLog = view.log[view.log.length - 1];
  const turnLine = TURN_LINES[(g?.event.seq ?? 0) % TURN_LINES.length];

  // Dragging a pile card down into the hand draws it.
  const pileDrag = (type: "drawStock" | "drawDiscard") => ({
    drag: canDraw,
    dragSnapToOrigin: true,
    dragElastic: 0.2,
    whileDrag: { scale: 1.15, rotate: 6, zIndex: 60 },
    onDrag: (_: unknown, info: { point: { x: number; y: number } }) => setOverHand(overElement("hand-zone", info.point, 0)),
    onDragEnd: (_: unknown, info: { point: { x: number; y: number } }) => {
      setOverHand(false);
      if (overElement("hand-zone", info.point, 0)) run({ type });
    },
  });

  return (
    <div className="game-root party-bg relative flex flex-col">
      {/* Top bar */}
      <header className="relative z-30 flex h-11 shrink-0 items-center gap-1.5 px-2">
        <Link href="/" className="grid h-9 w-9 place-items-center rounded-full bg-white/10" aria-label="Home (your seat stays saved)">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex -rotate-2 items-center gap-2 rounded-full border-2 border-white/80 bg-fuchsia-600 px-3 py-0.5 text-sm shadow-[0_3px_0_rgba(0,0,0,0.35)]">
          <span className="font-display font-extrabold tracking-widest text-white">{view.code}</span>
          <span className="font-bold text-white/80">R{view.round}</span>
          {room.live ? <Wifi className="h-3.5 w-3.5 text-lime-300" /> : <WifiOff className="h-3.5 w-3.5 text-white/50" />}
        </div>
        <button onClick={() => setSheet("points")} className="hidden min-w-0 flex-1 truncate text-center text-xs text-white/60 md:block" title="Move history">
          {lastLog}
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={() => setSheet("points")} className="flex h-9 items-center gap-1 rounded-full border-2 border-white/70 bg-amber-400 px-3 text-sm font-extrabold text-ink shadow-[0_3px_0_rgba(0,0,0,0.35)]" aria-label="Points table">
            <Trophy className="h-4 w-4" />
            <span>{mySeat.score > 0 ? `+${mySeat.score}` : mySeat.score}</span>
          </button>
          <button onClick={() => setStickers((v) => !v)} className="grid h-9 w-9 place-items-center rounded-full border-2 border-white/70 bg-lime-400 text-ink shadow-[0_3px_0_rgba(0,0,0,0.35)]" aria-label="Stickers">
            <Smile className="h-5 w-5" />
          </button>
          <FullscreenButton />
        </div>
        <AnimatePresence>{stickers && <StickerPanel onSend={(k) => room.react(k)} onClose={() => setStickers(false)} />}</AnimatePresence>
      </header>

      {/* Table */}
      <section className="relative z-10 min-h-0 flex-1">
        <div className="table-rim absolute inset-x-[3%] inset-y-[6%] rounded-[50%] p-[clamp(6px,1.4vw,12px)]">
          <div className="table-felt h-full w-full rounded-[50%]" />
        </div>
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="-mt-[14%] font-display text-[min(5vw,34px)] font-extrabold uppercase tracking-[0.3em] text-white/[0.08]">{view.settings.mode}</div>
        </div>

        {others.map(({ seat, s, pos }) => (
          <Opponent
            key={s.playerId}
            s={s}
            pos={pos}
            active={g?.turn === seat}
            tiplu={g?.tiplu ?? null}
            reaction={latestReaction(s.playerId)}
            hit={throws.some((t) => t.target === s.playerId && Date.now() - t.at > 900)}
            onAim={() => setAimAt(seat)}
          />
        ))}

        <AnimatePresence>
          {aimAt !== null && (
            <ThrowMenu
              name={view.seats[aimAt]?.nickname ?? ""}
              pos={posOf(aimAt)}
              onThrow={(id) => room.react(`throw:${id}`, view.seats[aimAt]?.playerId)}
              onClose={() => setAimAt(null)}
            />
          )}
        </AnimatePresence>

        {/* Center piles */}
        {g && (
          <div className="absolute left-1/2 top-[54%] z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
            <div className="flex items-end gap-[3vw]">
              <motion.button {...pileDrag("drawStock")} disabled={!canDraw} onClick={() => run({ type: "drawStock" })} className="relative touch-none" aria-label="Draw from stock">
                {g.tipluChosen && (
                  <div className="absolute left-1/2 top-1/2 -translate-x-[85%] -translate-y-1/2 rotate-90">
                    {g.tiplu ? <PlayingCard id={g.tiplu} tiplu={g.tiplu} size="mini" /> : <CardBack size="mini" />}
                  </div>
                )}
                <div className="relative [--card-h:var(--mini-h)]">
                  <CardBack className="absolute left-[3px] top-[-3px]" />
                  <CardBack className="absolute left-[1.5px] top-[-1.5px]" />
                  <motion.div animate={canDraw ? { y: [0, -5, 0], rotate: [0, -2, 0] } : { y: 0 }} transition={{ repeat: canDraw ? Infinity : 0, duration: 1.1 }}>
                    <CardBack className={canDraw ? "ring-4 ring-lime-300" : ""} />
                  </motion.div>
                </div>
                <span className="absolute -bottom-1 -right-2 rounded-full bg-black/80 px-1.5 text-[10px] font-bold">{g.stockCount}</span>
              </motion.button>
              <div id="discard-drop" className={`relative rounded-xl transition ${overDiscard ? "scale-110 ring-4 ring-fuchsia-400 ring-offset-2 ring-offset-transparent" : canDiscard ? "outline-dashed outline-2 outline-offset-4 outline-white/60" : ""}`}>
                <motion.button
                  {...pileDrag("drawDiscard")}
                  disabled={!canDraw || !g.discardTop}
                  onClick={() => run({ type: "drawDiscard" })}
                  className="relative touch-none [--card-h:var(--mini-h)]"
                  aria-label="Pick from discard pile"
                >
                  {g.discardTop ? (
                    <AnimatePresence mode="popLayout">
                      <motion.div
                        key={g.discardTop + g.discardCount}
                        initial={{ x: `${(discardOrigin.x - DISCARD_POS.x) * 4}%`, y: `${(discardOrigin.y - DISCARD_POS.y) * 4}%`, rotate: -25, opacity: 0.4 }}
                        animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 260, damping: 20 }}
                      >
                        <PlayingCard id={g.discardTop} tiplu={g.tiplu} size="mini" className={canDraw ? "ring-4 ring-lime-300" : ""} />
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    <div className="rounded-lg border-2 border-dashed border-white/40" style={{ height: "var(--mini-h)", width: "calc(var(--mini-h) * 0.7)" }} />
                  )}
                  <span className="absolute -bottom-1 -right-2 rounded-full bg-black/80 px-1.5 text-[10px] font-bold">{g.discardCount}</span>
                </motion.button>
                {canDiscard && <div className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-extrabold text-fuchsia-200">⬆ drop here</div>}
              </div>
            </div>
            <motion.div
              key={`${g.turn}-${view.status}`}
              initial={{ scale: 0.5, opacity: 0, rotate: -8 }}
              animate={{ scale: 1, opacity: 1, rotate: myTurn ? [-3, 3, -3] : 0 }}
              transition={myTurn ? { rotate: { repeat: Infinity, duration: 1 } } : {}}
              className={`rounded-full border-2 px-3 py-0.5 text-center font-display text-xs font-extrabold shadow-[0_3px_0_rgba(0,0,0,0.35)] sm:text-sm ${
                myTurn ? "border-white bg-lime-400 text-ink" : "border-white/40 bg-black/50"
              }`}
            >
              {view.status === "roundEnd"
                ? "Round over"
                : myTurn
                  ? g.phase === "draw"
                    ? `${turnLine} Card tana`
                    : g.phase === "discard"
                      ? "Ek card fala 👆"
                      : "Tiplu chhana 🎴"
                  : `${turnSeat?.nickname} ko palo… ⏳`}
            </motion.div>
            {!myTurn && view.status === "playing" && turnSeat && !turnSeat.online && (
              <button onClick={() => run({ type: "autoPlay" })} disabled={room.busy} className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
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

        {throws.map((t) => (
          <FlyingThrow key={t.id} reaction={t} from={facePos(t.playerId)} to={facePos(t.target!)} />
        ))}

        {/* Me: avatar, maal and shown melds */}
        <div className="absolute bottom-1 left-2 z-20 flex items-end gap-2">
          <div className="relative">
            <ReactionBubble reaction={latestReaction(mySeat.playerId)} />
            <HitMark on={throws.some((t) => t.target === mySeat.playerId && Date.now() - t.at > 900)}>
              <Avatar id={mySeat.avatar} size="var(--avatar)" ring={myTurn ? "ring-4 ring-lime-300 animate-pulse" : ""} />
            </HitMark>
          </div>
          <div className="flex flex-col items-start gap-0.5 pb-0.5">
            <span className="max-w-[110px] -rotate-2 truncate rounded-md bg-white px-1.5 text-xs font-extrabold text-ink">{mySeat.nickname}</span>
            {me.maal ? (
              <button onClick={() => setSheet("maal")} className="rounded-md bg-gradient-to-r from-amber-300 to-amber-500 px-1.5 text-xs font-extrabold text-ink shadow">
                💰 Maal {me.maal.points}
              </button>
            ) : (
              <span className={`text-[10px] font-bold uppercase ${me.seen ? "text-lime-300" : "text-white/50"}`}>{me.seen ? "Seen" : "Unseen"}</span>
            )}
            {toWin !== null && (
              <motion.button
                key={toWin}
                initial={{ scale: 1.6 }}
                animate={{ scale: 1 }}
                onClick={() => setSheet("maal")}
                className={`rounded-full px-2 py-0.5 font-display text-[11px] font-extrabold shadow ${toWin === 0 ? "wiggle bg-lime-400 text-ink" : toWin <= 2 ? "bg-fuchsia-500 text-white" : "bg-white/90 text-ink"}`}
              >
                {toWin === 0 ? "🔥 Finish now!" : `🎯 ${toWin} to win`}
              </motion.button>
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
                {selected.length === 1 && (
                  <ActionButton onClick={() => discard(selected[0])} disabled={room.busy} tone="gold">
                    <HandIcon className="h-4 w-4" /> Discard {cardLabel(selected[0])}
                  </ActionButton>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Hand */}
      <section id="hand-zone" className={`relative z-20 shrink-0 transition ${overHand ? "bg-lime-300/20" : ""}`} style={{ height: "calc(var(--card-h) + 22px)" }}>
        <div className="absolute -top-0 left-1 z-30 flex flex-col gap-1">
          <button onClick={() => setOrder(sortCards(order, "suit"))} className="rounded-md bg-black/50 px-1.5 py-1 text-[10px] font-bold" aria-label="Sort by suit">
            ♠♥
          </button>
          <button onClick={() => setOrder(sortCards(order, "rank"))} className="grid place-items-center rounded-md bg-black/50 px-1.5 py-1" aria-label="Sort by rank">
            <ArrowDownAZ className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="absolute inset-y-0 left-9 right-1">
          <Hand
            order={order}
            setOrder={setOrder}
            selected={selected}
            toggle={toggle}
            tiplu={g?.tiplu ?? null}
            locked={me.pickedFromDiscard}
            glow={myTurn}
            canDiscard={!!canDiscard}
            onDiscard={discard}
            onHoverDiscard={setOverDiscard}
            hidden={pending}
          />
        </div>
      </section>

      <AnimatePresence>
        {room.error && (
          <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -30, opacity: 0 }} className="fixed left-1/2 top-12 z-[90] max-w-[90vw] -translate-x-1/2 rounded-xl border-2 border-white bg-rose-600 px-4 py-2 text-center text-sm font-bold shadow-xl">
            {room.error}
          </motion.div>
        )}
      </AnimatePresence>

      {myTurn && g?.phase === "pickTiplu" && <TipluPicker count={g.stockCount} busy={room.busy} onPick={(i) => run({ type: "pickTiplu", index: i })} />}
      <AnimatePresence>{reveal && view.status === "playing" && <TipluReveal tiplu={reveal} onClose={() => setReveal(null)} />}</AnimatePresence>
      <AnimatePresence>{sheet && <TableSheet view={view} toWin={toWin} initial={sheet} onClose={() => setSheet(null)} />}</AnimatePresence>
      {view.status === "roundEnd" && view.result && (
        <ResultModal view={view} isHost={isHost} busy={room.busy} onNext={() => run({ type: "nextRound" })} onLobby={() => run({ type: "toLobby" })} />
      )}
      {portrait && !rotateDismissed && <RotateOverlay onDismiss={() => setRotateDismissed(true)} />}
    </div>
  );
}

// Shakes an avatar when something lands on it.
function HitMark({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <motion.div animate={on ? { x: [0, -6, 6, -4, 4, 0], rotate: [0, -8, 8, 0] } : { x: 0 }} transition={{ duration: 0.5 }}>
      {children}
    </motion.div>
  );
}

function ActionButton({ children, onClick, disabled, tone }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; tone: "gold" | "cream" | "green" }) {
  const cls =
    tone === "gold"
      ? "bg-amber-400 text-ink shadow-[0_4px_0_#b45309]"
      : tone === "green"
        ? "bg-lime-400 text-ink shadow-[0_4px_0_#4d7c0f]"
        : "bg-white text-ink shadow-[0_4px_0_#a8a29e]";
  return (
    <motion.button
      initial={{ scale: 0.6, opacity: 0, rotate: -6 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      whileTap={{ scale: 0.9, y: 3 }}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-10 items-center gap-1.5 rounded-2xl border-2 border-white/80 px-3.5 font-display text-sm font-extrabold uppercase disabled:opacity-40 sm:text-base ${cls}`}
    >
      {children}
    </motion.button>
  );
}

function Opponent({
  s,
  pos,
  active,
  tiplu,
  reaction,
  hit,
  onAim,
}: {
  s: SeatView;
  pos: Pos;
  active: boolean;
  tiplu: CardId | null;
  reaction?: { id: number; kind: string };
  hit: boolean;
  onAim: () => void;
}) {
  const edge = pos.x < 20 ? "left" : pos.x > 80 ? "right" : "center";
  const top = edge === "center";
  const style: React.CSSProperties =
    edge === "left" ? { left: "0.5%", top: `${pos.y}%` } : edge === "right" ? { right: "0.5%", top: `${pos.y}%` } : { left: `${pos.x}%`, top: `${pos.y}%`, transform: "translateX(-50%)" };
  return (
    <div className={`absolute z-20 flex gap-1 ${top ? "w-[clamp(150px,30vw,300px)] flex-row items-start" : "w-[clamp(96px,17vw,170px)] flex-col items-center"}`} style={style}>
      <button className="relative shrink-0" onClick={onAim} aria-label={`Throw something at ${s.nickname}`}>
        <ReactionBubble reaction={reaction} below={pos.y < 10} />
        <HitMark on={hit}>
          <motion.div animate={active ? { scale: [1, 1.1, 1], rotate: [0, -5, 5, 0] } : { scale: 1 }} transition={{ repeat: active ? Infinity : 0, duration: 1.1 }}>
            <Avatar id={s.avatar} size="var(--avatar)" ring={active ? "ring-4 ring-lime-300" : ""} />
          </motion.div>
        </HitMark>
        <span className={`absolute -right-0.5 bottom-0 h-3 w-3 rounded-full border-2 border-[#1a1033] ${s.online ? "bg-lime-400" : "bg-rose-400"}`} title={s.online ? "Online" : "Offline"} />
        {s.cardCount !== null && <span className="absolute -left-3 top-0 flex items-center gap-0.5 rounded-md bg-black/80 px-1 text-[10px] font-bold">🂠 {s.cardCount}</span>}
        <span className="absolute -bottom-1 -left-2 text-sm">🎯</span>
      </button>
      <div className={`flex min-w-0 flex-col gap-0.5 ${top ? "items-start" : "items-center"} max-w-full`}>
        <div className={`max-w-full -rotate-2 truncate rounded-md px-1.5 text-xs font-extrabold ${active ? "bg-lime-400 text-ink" : "bg-white text-ink"}`}>{s.nickname}</div>
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase">
          <span className={s.seen ? "text-lime-300" : "text-white/50"}>{s.seen ? (s.seen === "dublees" ? "Seen · Dublee" : "Seen") : "Unseen"}</span>
          {!s.online && <span className="text-rose-300">· away</span>}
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
