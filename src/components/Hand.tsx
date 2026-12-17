"use client";

import { animate, motion, useMotionValue, type PanInfo } from "framer-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CardId, parseCard } from "@/lib/game/cards";
import { PlayingCard } from "./PlayingCard";

const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3, M: 4 } as const;

export function sortCards(cards: CardId[], by: "suit" | "rank"): CardId[] {
  return [...cards].sort((a, b) => {
    const x = parseCard(a);
    const y = parseCard(b);
    return by === "suit"
      ? SUIT_ORDER[x.suit] - SUIT_ORDER[y.suit] || x.rank - y.rank
      : x.rank - y.rank || SUIT_ORDER[x.suit] - SUIT_ORDER[y.suit];
  });
}

// Remembers the player's own card arrangement per room and round; new cards land on the right.
export function useHandOrder(key: string, hand: CardId[]) {
  const [order, setOrder] = useState<CardId[]>([]);
  const lastKey = useRef("");
  useEffect(() => {
    let saved: CardId[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {}
    const fresh = lastKey.current !== key;
    lastKey.current = key;
    setOrder((cur) => {
      const base = !fresh ? cur : saved.length ? saved : sortCards(hand, "suit");
      const kept = base.filter((c) => hand.includes(c));
      const next = [...kept, ...hand.filter((c) => !kept.includes(c))];
      return next.length === cur.length && next.every((c, i) => c === cur[i]) ? cur : next;
    });
  }, [key, hand]);
  useEffect(() => {
    if (order.length) localStorage.setItem(key, JSON.stringify(order));
  }, [key, order]);
  return [order, setOrder] as const;
}

// True when a screen point is over the element with this id (with some slack for fingers).
export function overElement(id: string, point: { x: number; y: number }, slack = 24) {
  const r = document.getElementById(id)?.getBoundingClientRect();
  return !!r && point.x > r.left - slack && point.x < r.right + slack && point.y > r.top - slack && point.y < r.bottom + slack;
}

interface Props {
  order: CardId[];
  setOrder: (o: CardId[]) => void;
  selected: CardId[];
  toggle: (c: CardId) => void;
  tiplu: CardId | null;
  locked?: CardId | null;
  glow?: boolean;
  canDiscard: boolean;
  onDiscard: (c: CardId) => void;
  onHoverDiscard?: (over: boolean) => void;
  hidden?: CardId | null;
}

// The player's fan of cards: drag sideways to rearrange, drag up onto the discard pile to throw, tap to select.
export function Hand({ order, setOrder, selected, toggle, tiplu, locked, glow, canDiscard, onDiscard, onHoverDiscard, hidden }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, cardW: 50, cardH: 72 });
  const [drag, setDrag] = useState<{ id: CardId; to: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const cardH = Math.min(128, Math.max(62, window.innerHeight * 0.21));
      setDims({ w: el.clientWidth, cardW: cardH * 0.7, cardH });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cards = order.filter((c) => c !== hidden);
  const n = cards.length;
  const step = n > 1 ? Math.min(dims.cardW + 4, (dims.w - dims.cardW - 8) / (n - 1)) : dims.cardW;
  const start = (dims.w - (dims.cardW + (n - 1) * step)) / 2;
  const indexAt = (x: number) => Math.max(0, Math.min(n - 1, Math.round((x - start) / step)));

  // Where each card sits right now, making room for the one being dragged.
  const slots = useMemo(() => {
    if (!drag) return new Map(cards.map((c, i) => [c, i]));
    const rest = cards.filter((c) => c !== drag.id);
    rest.splice(drag.to, 0, drag.id);
    return new Map(rest.map((c, i) => [c, i]));
  }, [cards, drag]);

  return (
    <div ref={box} className={`relative h-full w-full ${glow ? "rounded-t-3xl bg-gradient-to-t from-marigold/25 to-transparent" : ""}`}>
      {cards.map((c, i) => (
        <HandCard
          key={c}
          id={c}
          left={start + (slots.get(c) ?? i) * step}
          z={drag?.id === c ? 200 : (slots.get(c) ?? i)}
          selected={selected.includes(c)}
          locked={locked === c}
          tiplu={tiplu}
          cardH={dims.cardH}
          onTap={() => toggle(c)}
          onDragMove={(x, point) => {
            const lifted = canDiscard && overElement("discard-drop", point, 56);
            onHoverDiscard?.(lifted);
            const to = indexAt(x);
            setDrag((d) => (d?.id === c && d.to === to ? d : { id: c, to }));
          }}
          onDrop={(x, point) => {
            onHoverDiscard?.(false);
            setDrag(null);
            if (canDiscard && overElement("discard-drop", point, 56)) {
              onDiscard(c);
              return;
            }
            const to = indexAt(x);
            const rest = cards.filter((k) => k !== c);
            rest.splice(to, 0, c);
            const full = hidden && order.includes(hidden) ? [...rest, hidden] : rest;
            setOrder(full);
          }}
        />
      ))}
    </div>
  );
}

function HandCard({
  id,
  left,
  z,
  selected,
  locked,
  tiplu,
  cardH,
  onTap,
  onDragMove,
  onDrop,
}: {
  id: CardId;
  left: number;
  z: number;
  selected: boolean;
  locked: boolean;
  tiplu: CardId | null;
  cardH: number;
  onTap: () => void;
  onDragMove: (x: number, point: PanInfo["point"]) => void;
  onDrop: (x: number, point: PanInfo["point"]) => void;
}) {
  const x = useMotionValue(left);
  const y = useMotionValue(-80);
  const dragging = useRef(false);
  const leftNow = useRef(left);
  leftNow.current = left;

  useEffect(() => {
    if (!dragging.current) animate(x, left, { type: "spring", stiffness: 520, damping: 38 });
  }, [left, x]);
  useEffect(() => {
    if (!dragging.current) animate(y, selected ? -cardH * 0.18 : 0, { type: "spring", stiffness: 520, damping: 32 });
  }, [selected, y, cardH]);

  return (
    <motion.div
      drag
      dragMomentum={false}
      dragElastic={0}
      onTap={onTap}
      onDragStart={() => (dragging.current = true)}
      onDrag={(_, info) => onDragMove(x.get(), info.point)}
      onDragEnd={(_, info) => {
        dragging.current = false;
        onDrop(x.get(), info.point);
        animate(x, leftNow.current, { type: "spring", stiffness: 520, damping: 38 });
        animate(y, selected ? -cardH * 0.18 : 0, { type: "spring", stiffness: 520, damping: 32 });
      }}
      whileDrag={{ scale: 1.12, rotate: -4 }}
      style={{ x, y, zIndex: z, touchAction: "none" }}
      className="absolute bottom-1 left-0 cursor-grab active:cursor-grabbing"
    >
      <PlayingCard id={id} tiplu={tiplu} selected={selected} />
      {locked && (
        <div className="absolute inset-x-0 -top-0.5 rounded-t bg-sindoor px-0.5 text-center text-[9px] font-bold leading-tight text-white">PICKED</div>
      )}
    </motion.div>
  );
}
