"use client";

import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { ArrowLeft, Check, Copy, Eye, Layers, Rows3, Share2, Smile, Trophy, Wand2, Wifi, WifiOff, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CardId } from "@/lib/game/cards";
import { arrangeDublees, arrangeHand, arrangeRuns } from "@/lib/game/groups";
import { cardsToWin } from "@/lib/game/hint";
import { findDublees, findTriples, openingKind } from "@/lib/game/melds";
import type { RoomView, SeatView } from "@/lib/game/view";
import type { useRoom } from "@/lib/client/useRoom";
import { play } from "@/lib/client/sound";
import { throwableOf } from "@/lib/stickers";
import { Avatar } from "./Avatar";
import { Hand, overElement, useHandGroups } from "./Hand";
import { FullscreenButton, ReactionBubble, ResultModal, RotateOverlay, TipluPicker, TipluReveal, usePortrait } from "./Overlays";
import { CardBack, MeldChip, PlayingCard } from "./PlayingCard";
import { FlyingThrow, type Pos, TableSheet, ThrowMenu } from "./TableExtras";
import { FunPanel, MoveHistory, type Toast, Toasts, TunnelaBadge, tunnelaBonus, useChatFeed, useSeatToasts } from "./TableHud";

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

export function GameTable({ room, view }: { room: Room; view: RoomView }) {
  const me = view.me!;
  const g = view.game;
  const n = view.seats.length;
  const mySeat = view.seats[me.seat];
  const isHost = view.hostId === mySeat.playerId;
  const myTurn = !!g && view.status === "playing" && g.turn === me.seat;
  const tiplu = g?.tiplu ?? null;
  const sc = view.settings.scoring;
  const { groups, setGroups } = useHandGroups(`vandol.groups.${view.code}.${view.round}`, me.hand, tiplu);
  const [funOpen, setFunOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [reveal, setReveal] = useState<CardId | null>(null);
  const [aimAt, setAimAt] = useState<number | null>(null);
  const [overDiscard, setOverDiscard] = useState(false);
  const [overHand, setOverHand] = useState(false);
  const [pulling, setPulling] = useState<"drawStock" | "drawDiscard" | null>(null);
  const [pending, setPending] = useState<CardId | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [picking, setPicking] = useState<Set<CardId> | null>(null);
  const handShake = useAnimationControls();
  const portrait = usePortrait();

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((cur) => [...cur.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((cur) => cur.filter((x) => x.id !== id)), 3200);
  }, []);
  useSeatToasts(view, pushToast);
  const chat = useChatFeed(view, funOpen);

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

  useEffect(() => setPending((p) => (p && me.hand.includes(p) ? p : null)), [me.hand]);
  const canShow = myTurn && g?.phase === "discard" && !me.seen;
  useEffect(() => {
    if (!canShow) setPicking(null);
  }, [canShow]);

  // Show the Maal once, the moment this player first sees the Tiplu.
  const prevTiplu = useRef<CardId | null>(tiplu);
  useEffect(() => {
    if (tiplu && !prevTiplu.current) {
      setReveal(tiplu);
      play("maal");
    }
    prevTiplu.current = tiplu;
  }, [tiplu]);

  const wasMyTurn = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !wasMyTurn.current) {
      play("turn");
      navigator.vibrate?.(40);
    }
    wasMyTurn.current = myTurn;
  }, [myTurn]);

  useEffect(() => {
    if (!room.error) return;
    play("error");
    handShake.start({ x: [0, -7, 7, -5, 5, 0], transition: { duration: 0.35 } });
  }, [room.error, handShake]);

  const resultRound = view.status === "roundEnd" ? view.result?.round : undefined;
  const iWon = view.result?.winnerId === mySeat.playerId;
  useEffect(() => {
    if (resultRound !== undefined) play(iWon ? "win" : "lose");
  }, [resultRound, iWon]);

  // A new deal animates the hand in once per round.
  const dealt = useRef(new Set<number>());
  const freshDeal = g?.event.type === "deal" && !dealt.current.has(view.round);
  useEffect(() => {
    if (!freshDeal) return;
    play("deal");
    const t = setTimeout(() => dealt.current.add(view.round), 50);
    return () => clearTimeout(t);
  }, [freshDeal, view.round]);

  // Cards flying between the piles and other players, with matching sounds.
  const [flights, setFlights] = useState<{ id: number; from: Pos; to: Pos; card?: CardId; delay?: number }[]>([]);
  const lastSeq = useRef(g?.event.seq ?? 0);
  useEffect(() => {
    const ev = g?.event;
    if (!ev || ev.seq === lastSeq.current) return;
    lastSeq.current = ev.seq;
    if (ev.type === "drawStock" || ev.type === "drawDiscard") play("draw");
    if (ev.type === "discard" || ev.type === "auto") play("discard");
    if (ev.type === "show" || ev.type === "expose") play("group");
    const add = (list: { from: Pos; to: Pos; card?: CardId; delay?: number }[]) => {
      const base = ev.seq * 100;
      setFlights((cur) => [...cur, ...list.map((f, i) => ({ id: base + i, ...f }))]);
      setTimeout(() => setFlights((cur) => cur.filter((x) => x.id < base || x.id >= base + list.length)), 2000);
    };
    if (ev.type === "deal") {
      add(others.flatMap((o, oi) => [0, 1, 2].map((k) => ({ from: { x: 50, y: 50 }, to: o.pos, delay: (k * others.length + oi) * 0.08 }))));
      return;
    }
    if (ev.seat === me.seat) return;
    const to = posOf(ev.seat);
    if (ev.type === "drawStock") add([{ from: STOCK_POS, to }]);
    if (ev.type === "drawDiscard") add([{ from: DISCARD_POS, to, card: ev.card }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.event.seq]);

  const latestReaction = (playerId: string) => {
    const list = room.reactions.filter((r) => r.playerId === playerId && !throwableOf(r.kind) && Date.now() - r.at < 3500);
    const bubble = chat.bubbles.filter((b) => b.playerId === playerId).pop();
    const last = list[list.length - 1];
    if (bubble && (!last || bubble.at > last.at)) return { id: -bubble.id, kind: `text:${bubble.text}` };
    return last;
  };
  const throws = room.reactions.filter((r) => throwableOf(r.kind) && r.target && Date.now() - r.at < 3000);

  const discard = async (c: CardId) => {
    setPending(c);
    if (!(await room.act({ type: "discard", card: c }))) setPending(null);
  };
  const share = async () => {
    const link = `${location.origin}/room/${view.code}`;
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ title: "Marriage", text: `Room ${view.code}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        pushToast({ text: "Invite link copied", tone: "gold" });
      }
    } catch {}
  };
  // Show: suggest the cards that work, the player decides which ones to lay down.
  const needMelds = Math.max(0, 3 - mySeat.shown.filter((m) => m.exposed).length);
  const startShow = () => {
    const melds = findTriples(me.hand, needMelds, openingKind) ?? findDublees(me.hand, 7)?.slice(0, 7) ?? [];
    setPicking(new Set(melds.flatMap((m) => m.cards)));
  };
  const togglePick = useCallback((c: CardId) => {
    play("select");
    setPicking((cur) => {
      if (!cur) return cur;
      const next = new Set(cur);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }, []);
  const confirmShow = async () => {
    if (picking && (await room.act({ type: "show", cards: [...picking] }))) setPicking(null);
  };
  const arrange = (next: CardId[][]) => {
    setGroups(next);
    play("group");
  };

  const hasTunnela = useMemo(() => !!findTriples(me.hand, 1, (t) => (openingKind(t) === "tunnela" ? "tunnela" : null)), [me.hand]);
  const toWin = useMemo(
    () => (tiplu && me.seen ? cardsToWin(me.hand, tiplu, me.seen, myTurn && g?.phase === "discard" ? me.hand.length - 1 : me.hand.length) : null),
    [me.hand, me.seen, tiplu, g?.phase, myTurn],
  );
  const turnSeat = g ? view.seats[g.turn] : null;
  const discardOrigin = g && g.event.type !== "drawDiscard" && g.event.seat !== me.seat ? posOf(g.event.seat) : DISCARD_POS;
  const canDraw = myTurn && g?.phase === "draw" && !room.busy;
  const canDiscard = myTurn && g?.phase === "discard" && !room.busy;
  const myTunnela = tunnelaBonus(mySeat.shown, tiplu, sc);

  // Drawing: drag the deck or the discard card down into your hand.
  const pileDrag = (type: "drawStock" | "drawDiscard") => ({
    drag: canDraw,
    dragSnapToOrigin: true,
    dragElastic: 0.15,
    whileDrag: { scale: 1.12, rotate: 5, zIndex: 60 },
    style: { opacity: pulling === type ? 0 : 1, touchAction: "none" as const },
    onDrag: (_: unknown, info: { point: { x: number; y: number }; offset: { x: number; y: number } }) =>
      setOverHand(overElement("hand-zone", info.point, 0) || Math.hypot(info.offset.x, info.offset.y) > 70),
    onDragEnd: async (_: unknown, info: { point: { x: number; y: number }; offset: { x: number; y: number } }) => {
      setOverHand(false);
      // Pulled into the hand, or just far enough off the pile: either way it's a draw.
      if (!overElement("hand-zone", info.point, 0) && Math.hypot(info.offset.x, info.offset.y) < 70) return;
      setPulling(type);
      await room.act({ type });
      setPulling(null);
    },
  });

  const hint = !g
    ? ""
    : view.status === "roundEnd"
      ? "Round over"
      : myTurn
        ? g.phase === "draw"
          ? "Your turn: drag a card into your hand"
          : g.phase === "discard"
            ? toWin === 0
              ? "Throw your last card to finish!"
              : "Drag a card onto the table to throw it"
            : "Pick the Tiplu"
        : `${turnSeat?.nickname}'s turn`;

  const iconBtn = "grid h-9 w-9 shrink-0 place-items-center rounded-full border border-amber-200/30 bg-black/40 text-amber-50 hover:bg-black/60";

  return (
    <div className="game-root party-bg relative flex flex-col">
      {/* Top bar */}
      <header className="relative z-30 flex h-11 shrink-0 items-center gap-1.5 px-2">
        <Link href="/" className={iconBtn} aria-label="Home (your seat stays saved)">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <button onClick={share} className="flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/60 bg-black/50 px-2.5 py-1 text-sm" title="Copy invite link">
          <span className="font-display font-extrabold tracking-widest text-amber-300">{view.code}</span>
          {room.live ? <Wifi className="h-3.5 w-3.5 text-emerald-300" /> : <WifiOff className="h-3.5 w-3.5 text-white/50" />}
          <Share2 className="h-3.5 w-3.5 text-white/70" />
        </button>
        <div className="flex min-w-0 flex-1 justify-center" />
        <div className="flex shrink-0 items-center gap-1">
          <MoveHistory view={view} />
          <button onClick={() => setSheet(true)} className="flex h-9 items-center gap-1 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-2.5 text-sm font-extrabold text-ink shadow" aria-label="Points and rules">
            <Trophy className="h-4 w-4" />
            <span>{mySeat.score > 0 ? `+${mySeat.score}` : mySeat.score}</span>
          </button>
          <motion.button
            onClick={() => setFunOpen((v) => !v)}
            whileTap={{ scale: 0.85, rotate: -15 }}
            className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 to-amber-400 text-white shadow"
            aria-label="Slang, emoji and chat"
          >
            <Smile className="h-5 w-5" />
            {chat.unread > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold">{chat.unread}</span>}
          </motion.button>
          <FullscreenButton />
        </div>
      </header>

      {/* Table */}
      <section className="relative z-10 min-h-0 flex-1">
        <div className="table-rim absolute inset-x-[3%] inset-y-[6%] rounded-[50%] p-[clamp(6px,1.4vw,14px)]">
          <div className="table-felt h-full w-full rounded-[50%]" />
        </div>
        <TableLights />
        <div className="pointer-events-none absolute inset-x-[3%] inset-y-[6%] overflow-hidden rounded-[50%]">
          {FLOATERS.map((f, i) => (
            <span key={i} className="felt-floater absolute font-bold" style={{ left: `${f.x}%`, top: `${f.y}%`, fontSize: f.size, animationDelay: `${f.delay}s`, color: f.red ? "rgba(255,120,120,0.16)" : "rgba(255,255,255,0.1)" }}>
              {f.s}
            </span>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="-mt-[17%] flex flex-col items-center short:-mt-[22%]">
            <div className="felt-mark font-display text-[min(7vw,52px)] font-extrabold uppercase leading-none tracking-[0.35em] short:text-[min(5vw,30px)]">Marriage</div>
            <div className="vandol-mark -mt-1 -rotate-3 font-display text-[min(3.4vw,30px)] font-extrabold italic leading-none short:text-[min(2.6vw,20px)]">Vandol Edition</div>
          </div>
        </div>

        {others.map(({ seat, s, pos }) => (
          <Opponent
            key={s.playerId}
            s={s}
            pos={pos}
            active={g?.turn === seat && view.status === "playing"}
            tiplu={tiplu}
            tunnela={tunnelaBonus(s.shown, tiplu, sc)}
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

        {/* Center piles: drag from them to draw, drag a card onto the discard pile to throw */}
        {g && (
          <div className="absolute left-1/2 top-[54%] z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
            <div className="flex items-end gap-[3vw]">
              {tiplu && <MaalCard tiplu={tiplu} />}
              <div className="flex flex-col items-center gap-0.5">
                <div className="relative">
                  {g.tipluChosen && !tiplu && (
                    <div className="absolute left-1/2 top-1/2 -translate-x-[85%] -translate-y-1/2 rotate-90">
                      <CardBack size="mini" />
                    </div>
                  )}
                  <div className="relative [--card-h:var(--mini-h)]">
                    <CardBack className="absolute left-[3px] top-[-3px]" />
                    <CardBack className="absolute left-[1.5px] top-[-1.5px]" />
                    <motion.div {...pileDrag("drawStock")} className={`relative ${canDraw ? "cursor-grab" : ""}`} aria-label="Deck: drag into your hand">
                      <CardBack className={canDraw ? "ring-4 ring-amber-300" : ""} />
                    </motion.div>
                  </div>
                </div>
                <span className="rounded-full bg-black/60 px-1.5 text-[9px] font-bold uppercase tracking-wider text-white/80">Deck {g.stockCount}</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <div
                  id="discard-drop"
                  className={`relative rounded-lg transition ${overDiscard ? "scale-110 ring-4 ring-amber-300" : canDiscard ? "outline-dashed outline-2 outline-offset-4 outline-amber-200/70" : ""}`}
                >
                  {g.discardTop ? (
                    <motion.div {...pileDrag("drawDiscard")} className={`relative [--card-h:var(--mini-h)] ${canDraw ? "cursor-grab" : ""}`} aria-label="Discard pile: drag into your hand">
                      <AnimatePresence mode="popLayout">
                        <motion.div
                          key={g.discardTop + g.discardCount}
                          initial={{ x: `${(discardOrigin.x - DISCARD_POS.x) * 4}%`, y: `${(discardOrigin.y - DISCARD_POS.y) * 4}%`, rotate: discardOrigin === DISCARD_POS ? 0 : -25, opacity: 0.4 }}
                          animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                          transition={{ type: "spring", stiffness: 260, damping: 22 }}
                        >
                          <PlayingCard id={g.discardTop} tiplu={tiplu} size="mini" className={canDraw ? "ring-4 ring-amber-300" : ""} />
                        </motion.div>
                      </AnimatePresence>
                    </motion.div>
                  ) : (
                    <div className="rounded-lg border-2 border-dashed border-white/40" style={{ height: "var(--mini-h)", width: "calc(var(--mini-h) * 0.7)" }} />
                  )}

                </div>
                <span className="rounded-full bg-black/60 px-1.5 text-[9px] font-bold uppercase tracking-wider text-white/80">Discard {g.discardCount}</span>
              </div>
            </div>
            <motion.div
              key={hint}
              initial={{ scale: 0.7, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              className={`whitespace-nowrap rounded-full border px-3 py-0.5 text-center font-display text-xs font-extrabold shadow-lg sm:text-sm ${
                myTurn ? "border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-ink" : "border-white/20 bg-black/60 text-white"
              }`}
            >
              {hint}
            </motion.div>
            {!myTurn && view.status === "playing" && turnSeat && !turnSeat.online && (
              <button onClick={() => room.act({ type: "autoPlay" })} disabled={room.busy} className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                {turnSeat.nickname} away: auto-play turn
              </button>
            )}
          </div>
        )}

        {flights.map((f) => (
          <motion.div
            key={f.id}
            className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            initial={{ left: `${f.from.x}%`, top: `${f.from.y}%`, scale: 1, opacity: 0 }}
            animate={{ left: `${f.to.x}%`, top: `${f.to.y + 8}%`, scale: 0.6, opacity: [1, 1, 0] }}
            transition={{ duration: 0.55, ease: "easeInOut", delay: f.delay ?? 0 }}
          >
            {f.card ? <PlayingCard id={f.card} size="mini" /> : <CardBack size="mini" />}
          </motion.div>
        ))}

        {throws.map((t) => (
          <FlyingThrow key={t.id} reaction={t} from={facePos(t.playerId)} to={facePos(t.target!)} />
        ))}

        {/* Me */}
        <div className="absolute bottom-1 left-2 z-20 flex items-end gap-2">
          <div className="relative">
            <ReactionBubble reaction={latestReaction(mySeat.playerId)} />
            <HitMark on={throws.some((t) => t.target === mySeat.playerId && Date.now() - t.at > 900)}>
              <div className={myTurn ? "turn-glow" : ""}>
                <Avatar id={mySeat.avatar} size="var(--avatar)" />
              </div>
            </HitMark>
          </div>
          <div className="flex flex-col items-start gap-0.5 pb-0.5">
            <span className="max-w-[110px] truncate rounded-md border border-amber-300/50 bg-black/60 px-1.5 text-xs font-extrabold text-amber-50">{mySeat.nickname}</span>
            <span className={`text-[10px] font-bold uppercase ${me.seen ? "text-emerald-300" : "text-white/50"}`}>
              {me.seen ? (me.seen === "dublees" ? "Seen · Dublee" : "Seen") : "Unseen"}
            </span>
            <TunnelaBadge points={myTunnela} seen={!!me.seen} />
          </div>
        </div>
        {mySeat.shown.length > 0 && (
          <div className="absolute bottom-1 left-1/2 z-20 flex max-w-[48%] -translate-x-1/2 flex-wrap justify-center gap-1">
            {mySeat.shown.map((m, i) => (
              <MeldChip key={i} cards={m.cards} tiplu={tiplu} exposed={m.exposed} />
            ))}
          </div>
        )}

        {/* Show and expose */}
        {view.status === "playing" && g && (
          <div className="absolute bottom-1 right-2 z-20 flex flex-col items-end gap-1.5">
            {me.canExpose && hasTunnela && (
              <ActionButton onClick={() => room.act({ type: "expose" })} disabled={room.busy} tone="green">
                <Layers className="h-4 w-4" /> Expose Tunnela +{sc.tunnela.normal}
              </ActionButton>
            )}
            {canShow && !picking && (
              <ActionButton onClick={startShow} disabled={room.busy} tone="gold">
                <Eye className="h-4 w-4" /> Show
              </ActionButton>
            )}
          </div>
        )}
      </section>

      {/* Choosing the cards to show */}
      <AnimatePresence>
        {picking && (
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            className="absolute bottom-[calc(var(--card-h)+26px)] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-2xl border-2 border-amber-300 bg-black/85 px-3 py-1.5 shadow-2xl"
          >
            <span className="text-xs font-bold sm:text-sm">
              Tap cards to show: <b className="text-amber-300">{needMelds * 3}</b> (sequences / tunnelas) or <b className="text-amber-300">14</b> (dublees) ·{" "}
              <b className={picking.size === needMelds * 3 || picking.size === 14 ? "text-emerald-300" : "text-white"}>{picking.size} picked</b>
            </span>
            <button onClick={confirmShow} disabled={room.busy || !picking.size} className="flex items-center gap-1 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-1 font-display text-sm font-extrabold text-ink disabled:opacity-40">
              <Check className="h-4 w-4" /> Show
            </button>
            <button onClick={() => setPicking(null)} className="rounded-xl bg-white/15 p-1.5" aria-label="Cancel show">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hand */}
      <motion.section
        id="hand-zone"
        animate={handShake}
        className={`relative z-20 shrink-0 transition-colors ${overHand ? "bg-amber-300/20" : ""}`}
        style={{ height: "calc(var(--card-h) + 18px)" }}
      >
        <div className="absolute bottom-1 left-1 top-1 z-30 flex w-11 flex-col justify-center gap-1">
          <ToolButton label="Run" title="Separate pure sequences and tunnelas" onClick={() => arrange(arrangeRuns(me.hand))}>
            <Rows3 className="h-4 w-4" />
          </ToolButton>
          <ToolButton label="Dub" title="Separate dublees (pairs)" onClick={() => arrange(arrangeDublees(me.hand))}>
            <Copy className="h-4 w-4" />
          </ToolButton>
          <ToolButton label="Arrange" title={tiplu ? "Arrange into melds with jokers" : "Arrange by suit"} onClick={() => arrange(arrangeHand(me.hand, tiplu))}>
            <Wand2 className="h-4 w-4" />
          </ToolButton>
        </div>
        <div className="absolute inset-y-0 left-12 right-1">
          <Hand
            key={view.round}
            groups={groups}
            setGroups={setGroups}
            tiplu={tiplu}
            locked={me.pickedFromDiscard}
            glow={myTurn}
            canDiscard={!!canDiscard}
            onDiscard={discard}
            onHoverDiscard={setOverDiscard}
            hidden={pending}
            deal={freshDeal}
            picking={picking}
            onPick={togglePick}
          />
        </div>
      </motion.section>

      <AnimatePresence>
        {room.error && (
          <motion.div
            initial={{ y: -30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -30, opacity: 0 }}
            className="fixed left-1/2 top-12 z-[90] max-w-[90vw] -translate-x-1/2 rounded-xl border border-white/60 bg-rose-600 px-4 py-2 text-center text-sm font-bold shadow-xl"
          >
            {room.error}
          </motion.div>
        )}
      </AnimatePresence>
      <Toasts toasts={toasts} />
      <AnimatePresence>
        {funOpen && <FunPanel view={view} onReact={(k) => room.react(k)} onChat={(text) => room.act({ type: "chat", text })} onClose={() => setFunOpen(false)} />}
      </AnimatePresence>

      {myTurn && g?.phase === "pickTiplu" && <TipluPicker count={g.stockCount} busy={room.busy} onPick={(i) => room.act({ type: "pickTiplu", index: i })} />}
      <AnimatePresence>
        {reveal && view.status === "playing" && (
          <TipluReveal tiplu={reveal} onClose={() => setReveal(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>{sheet && <TableSheet view={view} onClose={() => setSheet(false)} />}</AnimatePresence>
      {view.status === "roundEnd" && view.result && (
        <ResultModal view={view} isHost={isHost} busy={room.busy} onNext={() => room.act({ type: "nextRound" })} onLobby={() => room.act({ type: "toLobby" })} />
      )}
      {portrait && !rotateDismissed && <RotateOverlay onDismiss={() => setRotateDismissed(true)} />}
    </div>
  );
}

// The Maal for players who have seen it: big, glowing, labelled.
function MaalCard({ tiplu }: { tiplu: CardId }) {
  return (
    <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="flex flex-col items-center gap-0.5">
      <div className="maal-glow rounded-lg">
        <PlayingCard id={tiplu} size="mini" />
      </div>
      <span className="rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-2.5 font-display text-xs font-extrabold tracking-[0.2em] text-ink shadow">MAAL</span>
    </motion.div>
  );
}

const SUITS = ["♠", "♥", "♦", "♣"];
const FLOATERS = Array.from({ length: 14 }, (_, i) => ({
  s: SUITS[i % 4],
  red: i % 4 === 1 || i % 4 === 2,
  x: (i * 37 + 8) % 92,
  y: (i * 53 + 12) % 80,
  size: 18 + ((i * 7) % 22),
  delay: -((i * 1.7) % 9),
}));

// Twinkling bulbs around the table rim.
function TableLights() {
  return (
    <div className="pointer-events-none absolute inset-x-[3%] inset-y-[6%]">
      {Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        return (
          <span
            key={i}
            className="table-bulb absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: `${50 + Math.cos(a) * 49.3}%`, top: `${50 + Math.sin(a) * 48.6}%`, animationDelay: `${(i % 4) * 0.35}s` }}
          />
        );
      })}
    </div>
  );
}

// Small arrange button: icon with its name underneath.
function ToolButton({ children, onClick, label, title }: { children: React.ReactNode; onClick: () => void; label: string; title: string }) {
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      onClick={onClick}
      title={title}
      aria-label={title}
      className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-lg border border-amber-200/30 bg-black/55 py-0.5 text-amber-100 hover:bg-black/75"
    >
      {children}
      <span className="text-[8px] font-extrabold uppercase leading-none tracking-wide">{label}</span>
    </motion.button>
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

function ActionButton({ children, onClick, disabled, tone }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; tone: "gold" | "green" }) {
  const cls =
    tone === "gold"
      ? "bg-gradient-to-b from-amber-300 to-amber-500 text-ink shadow-[0_4px_0_#92400e]"
      : "bg-gradient-to-b from-emerald-400 to-emerald-600 text-ink shadow-[0_4px_0_#065f46]";
  return (
    <motion.button
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileTap={{ scale: 0.92, y: 3 }}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-100/60 px-3.5 font-display text-sm font-extrabold uppercase disabled:opacity-40 sm:text-base ${cls}`}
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
  tunnela,
  reaction,
  hit,
  onAim,
}: {
  s: SeatView;
  pos: Pos;
  active: boolean;
  tiplu: CardId | null;
  tunnela: number;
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
          <motion.div animate={active ? { scale: [1, 1.06, 1] } : { scale: 1 }} transition={{ repeat: active ? Infinity : 0, duration: 1.3 }} className={active ? "turn-glow" : ""}>
            <Avatar id={s.avatar} size="var(--avatar)" />
          </motion.div>
        </HitMark>
        <span className={`absolute -right-0.5 bottom-0 h-3 w-3 rounded-full border-2 border-[#06140e] ${s.online ? "bg-emerald-400" : "bg-rose-500"}`} title={s.online ? "Online" : "Offline"} />
        {s.cardCount !== null && (
          <span className="absolute -left-3 top-0 flex items-center gap-0.5 rounded-md border border-amber-200/40 bg-black/80 px-1 text-[10px] font-bold">
            <span className="inline-block h-2.5 w-2 rounded-[2px] bg-[#7a1620] ring-1 ring-white/80" /> {s.cardCount}
          </span>
        )}
      </button>
      <div className={`flex min-w-0 flex-col gap-0.5 ${top ? "items-start" : "items-center"} max-w-full`}>
        <div className={`max-w-full truncate rounded-md border px-1.5 text-xs font-extrabold ${active ? "border-amber-200 bg-amber-400 text-ink" : "border-amber-300/40 bg-black/60 text-amber-50"}`}>
          {s.nickname}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold uppercase">
          <span className={s.seen ? "text-emerald-300" : "text-white/50"}>{s.seen ? (s.seen === "dublees" ? "Seen · Dublee" : "Seen") : "Unseen"}</span>
          {!s.online && <span className="text-rose-300">· away</span>}
          <TunnelaBadge points={tunnela} seen={!!s.seen} />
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
