"use client";

import { animate, AnimatePresence, motion, useMotionValue, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CardId, parseCard } from "@/lib/game/cards";
import { autoArrange, describeGroup, sameGroups, syncGroups, type GroupInfo } from "@/lib/game/groups";
import { play } from "@/lib/client/sound";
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

// One group per suit, each sorted by rank.
export function groupBySuit(cards: CardId[]): CardId[][] {
  const by = new Map<string, CardId[]>();
  for (const c of sortCards(cards, "suit")) by.set(parseCard(c).suit, [...(by.get(parseCard(c).suit) ?? []), c]);
  return [...by.values()];
}

// The player's own arrangement of their hand into groups, saved per room and round, with undo.
export function useHandGroups(key: string, hand: CardId[], tiplu: CardId | null) {
  const [groups, setRaw] = useState<CardId[][]>([]);
  const [past, setPast] = useState<CardId[][][]>([]);
  const lastKey = useRef("");
  const handRef = useRef(hand);
  handRef.current = hand;

  useEffect(() => {
    const fresh = lastKey.current !== key;
    lastKey.current = key;
    if (fresh) setPast([]);
    setRaw((cur) => {
      let base = cur;
      if (fresh) {
        let saved: CardId[][] = [];
        try {
          const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
          if (Array.isArray(raw) && raw.every(Array.isArray)) saved = raw;
        } catch {}
        base = saved.length ? saved : autoArrange(hand, tiplu);
      }
      const next = syncGroups(base, hand, tiplu);
      return sameGroups(next, cur) ? cur : next;
    });
  }, [key, hand, tiplu]);

  useEffect(() => {
    if (groups.length) localStorage.setItem(key, JSON.stringify(groups));
  }, [key, groups]);

  const setGroups = useCallback((next: CardId[][]) => {
    setRaw((cur) => {
      const clean = next.filter((g) => g.length);
      if (sameGroups(clean, cur)) return cur;
      setPast((p) => [...p.slice(-29), cur]);
      return clean;
    });
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      setRaw(syncGroups(p[p.length - 1], handRef.current, tiplu));
      return p.slice(0, -1);
    });
  }, [tiplu]);

  return { groups, setGroups, undo, canUndo: past.length > 0 };
}

// True when a screen point is over the element with this id (with some slack for fingers).
export function overElement(id: string, point: { x: number; y: number }, slack = 24) {
  const r = document.getElementById(id)?.getBoundingClientRect();
  return !!r && point.x > r.left - slack && point.x < r.right + slack && point.y > r.top - slack && point.y < r.bottom + slack;
}

interface Layout {
  pos: Map<CardId, number>;
  spans: { x0: number; x1: number; cards: CardId[] }[];
  step: number;
  gap: number;
}

// Places groups left to right: cards overlap inside a group, groups sit apart.
function layout(groups: CardId[][], width: number, cardW: number): Layout {
  const n = groups.reduce((a, g) => a + g.length, 0);
  const k = groups.length;
  let step = cardW * 0.6;
  let gap = cardW * 0.32;
  const need = () => cardW + Math.max(0, n - 1) * step + Math.max(0, k - 1) * gap;
  if (need() > width) gap = Math.max(6, cardW * 0.14);
  if (need() > width && n > 1) step = Math.max(8, (width - cardW - Math.max(0, k - 1) * gap) / (n - 1));
  let x = Math.max(0, (width - need()) / 2);
  const pos = new Map<CardId, number>();
  const spans: Layout["spans"] = [];
  groups.forEach((g, gi) => {
    if (gi > 0) x += gap;
    const x0 = x;
    g.forEach((c, i) => {
      if (i > 0) x += step;
      pos.set(c, x);
    });
    spans.push({ x0, x1: x + cardW, cards: g });
    x += step;
  });
  return { pos, spans, step, gap };
}

type Slot = { group: number; index: number; newGroup: boolean; x: number };
const sameSlot = (a: Slot, b: Slot) => a.group === b.group && a.index === b.index && a.newGroup === b.newGroup;

// Every place the dragged card could go: inside a group, or as a new group between or around them.
function slotsFor(rest: CardId[][], l: Layout): Slot[] {
  const out: Slot[] = [];
  rest.forEach((g, gi) => {
    const first = l.pos.get(g[0])!;
    if (gi === 0) out.push({ group: 0, index: 0, newGroup: true, x: first - l.step - l.gap });
    g.forEach((c, i) => out.push({ group: gi, index: i, newGroup: false, x: l.pos.get(c)! }));
    const last = l.pos.get(g[g.length - 1])!;
    out.push({ group: gi, index: g.length, newGroup: false, x: last + l.step * 0.85 });
    out.push({ group: gi + 1, index: 0, newGroup: true, x: last + l.step + Math.max(l.gap, l.step * 0.6) });
  });
  return out;
}

function place(rest: CardId[][], card: CardId, s: Slot): CardId[][] {
  const out = rest.map((g) => [...g]);
  if (s.newGroup || !out[s.group]) out.splice(s.group, 0, [card]);
  else out[s.group].splice(s.index, 0, card);
  return out;
}

const without = (groups: CardId[][], c: CardId) => groups.map((g) => g.filter((k) => k !== c)).filter((g) => g.length);

const TONE: Record<GroupInfo["tone"], string> = {
  show: "bg-gradient-to-b from-amber-200 to-amber-400 text-ink",
  good: "bg-emerald-500 text-white",
  near: "bg-white/85 text-ink",
  bad: "bg-rose-600 text-white",
  loose: "bg-black/40 text-white/60",
};
const TRAY: Record<GroupInfo["tone"], string> = {
  show: "border-amber-300/80 bg-amber-300/10",
  good: "border-emerald-400/70 bg-emerald-400/10",
  near: "border-white/20 bg-white/5",
  bad: "border-rose-500/70 bg-rose-500/10",
  loose: "border-transparent",
};

interface Props {
  groups: CardId[][];
  setGroups: (g: CardId[][]) => void;
  selected: CardId[];
  toggle: (c: CardId) => void;
  tiplu: CardId | null;
  locked?: CardId | null;
  glow?: boolean;
  canDiscard: boolean;
  onDiscard: (c: CardId) => void;
  onHoverDiscard?: (over: boolean) => void;
  hidden?: CardId | null;
  deal?: boolean;
}

// The player's hand: tap to select, drag sideways to reorder or regroup, drag up onto the discard pile to throw.
export function Hand({ groups, setGroups, selected, toggle, tiplu, locked, glow, canDiscard, onDiscard, onHoverDiscard, hidden, deal }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, cardW: 50, cardH: 72 });
  const [drag, setDrag] = useState<{ id: CardId; slot: Slot } | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const probe = document.createElement("div");
      probe.style.height = "var(--card-h)";
      el.appendChild(probe);
      const cardH = probe.getBoundingClientRect().height || 72;
      probe.remove();
      setDims({ w: el.clientWidth, cardW: cardH * 0.7, cardH });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const visible = useMemo(() => groups.map((g) => g.filter((c) => c !== hidden)).filter((g) => g.length), [groups, hidden]);
  const shownGroups = useMemo(() => (drag ? place(without(visible, drag.id), drag.id, drag.slot) : visible), [visible, drag]);
  const l = useMemo(() => layout(shownGroups, dims.w, dims.cardW), [shownGroups, dims]);
  const infos = useMemo(() => shownGroups.map((g) => describeGroup(g, tiplu)), [shownGroups, tiplu]);
  const order = shownGroups.flat();

  // Nearest drop slot for a card, measured on the hand without that card so the target does not jitter.
  const nearest = (c: CardId, x: number): Slot => {
    const rest = without(visible, c);
    const slots = slotsFor(rest, layout(rest, dims.w, dims.cardW));
    if (!slots.length) return { group: 0, index: 0, newGroup: true, x: 0 };
    return slots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  };

  useEffect(() => {
    if (!reason) return;
    const t = setTimeout(() => setReason(null), 2600);
    return () => clearTimeout(t);
  }, [reason]);

  return (
    <div ref={box} className={`relative h-full w-full rounded-t-3xl transition-colors ${glow ? "bg-gradient-to-t from-amber-300/20 to-transparent" : ""}`}>
      {shownGroups.length > 1 &&
        l.spans.map((s, gi) => {
          const info = infos[gi];
          if (!info) return null;
          return (
            <div
              key={`tray-${gi}`}
              className={`pointer-events-none absolute bottom-0 rounded-xl border-2 transition-all duration-200 ${TRAY[info.tone]}`}
              style={{ left: s.x0 - 4, width: s.x1 - s.x0 + 8, height: dims.cardH + 10 }}
            />
          );
        })}
      {l.spans.map((s, gi) => {
        const info = infos[gi];
        if (!info || info.tone === "loose") return null;
        return (
          <button
            key={`label-${gi}-${s.cards[0]}`}
            onClick={() => info.reason && setReason(info.reason)}
            className={`absolute top-0 z-[250] max-w-[40vw] -translate-x-1/2 truncate whitespace-nowrap rounded-full px-1.5 py-px text-[9px] font-extrabold uppercase leading-tight tracking-wide shadow sm:text-[10px] ${TONE[info.tone]}`}
            style={{ left: (s.x0 + s.x1) / 2 }}
            title={info.reason ?? info.label}
          >
            {info.tone === "show" && "★ "}
            {info.label}
            {info.reason && " ⓘ"}
          </button>
        );
      })}
      {order.map((c, i) => (
        <HandCard
          key={c}
          id={c}
          left={l.pos.get(c) ?? 0}
          z={drag?.id === c ? 300 : i + 1}
          selected={selected.includes(c)}
          locked={locked === c}
          tiplu={tiplu}
          cardH={dims.cardH}
          dealFrom={deal ? { x: dims.w / 2 - dims.cardW / 2, delay: i * 0.035 } : undefined}
          onTap={() => {
            play("select");
            toggle(c);
          }}
          onDragMove={(x, point) => {
            onHoverDiscard?.(canDiscard && overElement("discard-drop", point, 56));
            const slot = nearest(c, x);
            setDrag((d) => (d?.id === c && sameSlot(d.slot, slot) ? d : { id: c, slot }));
          }}
          onDrop={(x, point) => {
            onHoverDiscard?.(false);
            setDrag(null);
            if (canDiscard && overElement("discard-drop", point, 56)) {
              onDiscard(c);
              return;
            }
            const next = place(without(visible, c), c, nearest(c, x));
            if (hidden && groups.some((g) => g.includes(hidden))) next.push([hidden]);
            play("group");
            setGroups(next);
          }}
        />
      ))}
      <AnimatePresence>
        {reason && (
          <motion.div
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            className="absolute -top-9 left-1/2 z-[320] -translate-x-1/2 whitespace-nowrap rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-xl"
          >
            {reason}
          </motion.div>
        )}
      </AnimatePresence>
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
  dealFrom,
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
  dealFrom?: { x: number; delay: number };
  onTap: () => void;
  onDragMove: (x: number, point: PanInfo["point"]) => void;
  onDrop: (x: number, point: PanInfo["point"]) => void;
}) {
  const x = useMotionValue(dealFrom ? dealFrom.x : left);
  const y = useMotionValue(dealFrom ? -cardH * 2.4 : -60);
  const rotate = useMotionValue(dealFrom ? 160 : 0);
  const opacity = useMotionValue(dealFrom ? 0 : 1);
  const dragging = useRef(false);
  const dealing = useRef(!!dealFrom);
  const leftNow = useRef(left);
  leftNow.current = left;
  const lift = selected ? -cardH * 0.2 : 0;

  useEffect(() => {
    if (!dealFrom) return;
    const opts = { delay: dealFrom.delay, type: "spring", stiffness: 240, damping: 26 } as const;
    animate(x, leftNow.current, opts);
    animate(rotate, 0, opts);
    animate(opacity, 1, { delay: dealFrom.delay, duration: 0.15 });
    animate(y, 0, {
      ...opts,
      onComplete: () => {
        dealing.current = false;
        animate(x, leftNow.current, { type: "spring", stiffness: 520, damping: 40 });
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (dealing.current) return;
    if (!dragging.current) animate(x, left, { type: "spring", stiffness: 520, damping: 40 });
  }, [left, x]);
  useEffect(() => {
    if (dealing.current) return;
    if (!dragging.current) animate(y, lift, { type: "spring", stiffness: 520, damping: 32 });
  }, [lift, y]);

  const scale = useMotionValue(1);
  const moved = useRef(false);
  const settle = () => {
    animate(scale, 1, { duration: 0.15 });
    animate(rotate, 0, { duration: 0.15 });
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      dragElastic={0}
      onTapStart={() => (moved.current = false)}
      onTap={() => {
        if (!moved.current) onTap();
      }}
      onDragStart={() => {
        moved.current = true;
        dragging.current = true;
        animate(scale, 1.12, { duration: 0.12 });
        animate(rotate, -4, { duration: 0.12 });
      }}
      onDrag={(_, info) => onDragMove(x.get(), info.point)}
      onDragEnd={(_, info) => {
        dragging.current = false;
        settle();
        onDrop(x.get(), info.point);
        animate(x, leftNow.current, { type: "spring", stiffness: 520, damping: 40 });
        animate(y, lift, { type: "spring", stiffness: 520, damping: 32 });
      }}
      style={{ x, y, rotate, scale, opacity, zIndex: z, touchAction: "none" }}
      className="absolute bottom-1 left-0 cursor-grab active:cursor-grabbing"
    >
      <PlayingCard id={id} tiplu={tiplu} selected={selected} />
      {locked && (
        <div className="absolute inset-x-0 -top-0.5 rounded-t bg-sindoor px-0.5 text-center text-[9px] font-bold leading-tight text-white">PICKED</div>
      )}
    </motion.div>
  );
}
