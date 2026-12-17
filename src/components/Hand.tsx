"use client";

import { Reorder } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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

interface Props {
  order: CardId[];
  setOrder: (o: CardId[]) => void;
  selected: CardId[];
  toggle: (c: CardId) => void;
  tiplu: CardId | null;
  locked?: CardId | null;
  glow?: boolean;
}

export function Hand({ order, setOrder, selected, toggle, tiplu, locked, glow }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, cardW: 50 });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const cardH = Math.min(128, Math.max(62, window.innerHeight * 0.21));
      setDims({ w: el.clientWidth, cardW: cardH * 0.7 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = order.length;
  const step = n > 1 ? Math.min(dims.cardW + 4, (dims.w - dims.cardW - 8) / (n - 1)) : dims.cardW;
  const overlap = step - dims.cardW;

  return (
    <div ref={box} className={`relative h-full w-full ${glow ? "rounded-t-2xl bg-marigold/10" : ""}`}>
      <Reorder.Group axis="x" values={order} onReorder={setOrder} className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-end" as="div">
        {order.map((c, i) => {
          const isSel = selected.includes(c);
          return (
            <Reorder.Item
              key={c}
              value={c}
              as="div"
              initial={{ y: -60, opacity: 0 }}
              animate={{ y: isSel ? -16 : 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}
              whileDrag={{ scale: 1.08, zIndex: 50 }}
              onTap={() => toggle(c)}
              style={{ marginLeft: i === 0 ? 0 : overlap, zIndex: i }}
              className="relative touch-none"
            >
              <PlayingCard id={c} tiplu={tiplu} selected={isSel} />
              {locked === c && (
                <div className="absolute inset-x-0 -top-0.5 rounded-t bg-sindoor px-0.5 text-center text-[9px] font-bold leading-tight text-white">PICKED</div>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
    </div>
  );
}
