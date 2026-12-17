"use client";

import { animate, motion, useMotionValue, type PanInfo } from "framer-motion";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CardId } from "@/lib/game/cards";
import { arrangeRuns, sameGroups, syncGroups } from "@/lib/game/groups";
import { play } from "@/lib/client/sound";
import { PlayingCard } from "./PlayingCard";

const SLIDE = { type: "spring", stiffness: 420, damping: 36, mass: 0.7 } as const;

// The player's own arrangement of their hand into groups, saved per room and round.
export function useHandGroups(key: string, hand: CardId[], tiplu: CardId | null) {
  const [groups, setRaw] = useState<CardId[][]>([]);
  const lastKey = useRef("");

  useEffect(() => {
    const fresh = lastKey.current !== key;
    lastKey.current = key;
    setRaw((cur) => {
      let base = cur;
      if (fresh) {
        let saved: CardId[][] = [];
        try {
          const raw = JSON.parse(localStorage.getItem(key) ?? "[]");
          if (Array.isArray(raw) && raw.every(Array.isArray)) saved = raw;
        } catch {}
        base = saved.length ? saved : arrangeRuns(hand);
      }
      const next = syncGroups(base, hand, tiplu);
      return sameGroups(next, cur) ? cur : next;
    });
  }, [key, hand, tiplu]);

  useEffect(() => {
    if (groups.length) localStorage.setItem(key, JSON.stringify(groups));
  }, [key, groups]);

  const setGroups = useCallback(
    (next: CardId[][]) =>
      setRaw((cur) => {
        const clean = next.filter((g) => g.length);
        return sameGroups(clean, cur) ? cur : clean;
      }),
    [],
  );

  return { groups, setGroups };
}

// True when a dragged card is up on the table, above the hand: dropping it there throws it.
export function onTable(point: { x: number; y: number }) {
  const r = document.getElementById("hand-zone")?.getBoundingClientRect();
  return !!r && point.y < r.top - 6;
}

// True when a screen point is over the element with this id (with some slack for fingers).
export function overElement(id: string, point: { x: number; y: number }, slack = 24) {
  const r = document.getElementById(id)?.getBoundingClientRect();
  return !!r && point.x > r.left - slack && point.x < r.right + slack && point.y > r.top - slack && point.y < r.bottom + slack;
}

interface Layout {
  pos: Map<CardId, number>;
  step: number;
  gap: number;
}

// Places groups left to right: cards overlap inside a group, groups sit a little apart.
function layout(groups: CardId[][], width: number, cardW: number): Layout {
  const n = groups.reduce((a, g) => a + g.length, 0);
  const k = groups.length;
  let step = cardW * 0.62;
  let gap = cardW * 0.32;
  const need = () => cardW + Math.max(0, n - 1) * step + Math.max(0, k - 1) * gap;
  // Squeeze the overlap first so groups stay clearly apart; shrink the gaps only as a last resort.
  if (need() > width && n > 1) step = (width - cardW - Math.max(0, k - 1) * gap) / (n - 1);
  if (step < cardW * 0.3 && n > 1) {
    step = cardW * 0.3;
    gap = Math.max(4, (width - cardW - (n - 1) * step) / Math.max(1, k - 1));
    if (gap < 4) {
      gap = 4;
      step = Math.max(8, (width - cardW - Math.max(0, k - 1) * gap) / (n - 1));
    }
  }
  gap = Math.min(gap, cardW * 0.32);
  let x = Math.max(0, (width - need()) / 2);
  const pos = new Map<CardId, number>();
  groups.forEach((g, gi) => {
    if (gi > 0) x += gap;
    g.forEach((c, i) => {
      if (i > 0) x += step;
      pos.set(c, x);
    });
    x += step;
  });
  return { pos, step, gap };
}

type Slot = { group: number; index: number; newGroup: boolean; x: number };
const sameSlot = (a: Slot, b: Slot) => a.group === b.group && a.index === b.index && a.newGroup === b.newGroup;

// Every place the dragged card could go: inside a group, or as its own group between or around them.
function slotsFor(rest: CardId[][], l: Layout): Slot[] {
  const out: Slot[] = [];
  rest.forEach((g, gi) => {
    if (gi === 0) out.push({ group: 0, index: 0, newGroup: true, x: l.pos.get(g[0])! - l.step - l.gap });
    g.forEach((c, i) => out.push({ group: gi, index: i, newGroup: false, x: l.pos.get(c)! }));
    const last = l.pos.get(g[g.length - 1])!;
    out.push({ group: gi, index: g.length, newGroup: false, x: last + l.step * 0.8 });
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
const nearest = (slots: Slot[], x: number) => slots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));

interface Props {
  groups: CardId[][];
  setGroups: (g: CardId[][]) => void;
  tiplu: CardId | null;
  locked?: CardId | null;
  glow?: boolean;
  canDiscard: boolean;
  onDiscard: (c: CardId) => void;
  onHoverDiscard?: (over: boolean) => void;
  hidden?: CardId | null;
  deal?: boolean;
  picking?: Set<CardId> | null;
  onPick?: (c: CardId) => void;
}

interface CardApi {
  move: (c: CardId, x: number, point: PanInfo["point"]) => void;
  drop: (c: CardId, x: number, point: PanInfo["point"]) => "discard" | "stay";
  discardTarget: () => { x: number; y: number; scale: number } | null;
  discard: (c: CardId) => void;
  pick: (c: CardId) => void;
}

// The player's hand: drag sideways to reorder or regroup, drag up onto the discard pile to throw.
export function Hand({ groups, setGroups, tiplu, locked, glow, canDiscard, onDiscard, onHoverDiscard, hidden, deal, picking, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, cardW: 50, cardH: 72 });
  const [drag, setDrag] = useState<{ id: CardId; slot: Slot } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const probe = document.createElement("div");
      probe.style.height = "var(--card-h)";
      el.appendChild(probe);
      const cardH = probe.getBoundingClientRect().height || 72;
      probe.remove();
      setDims((d) => (d.w === el.clientWidth && d.cardH === cardH ? d : { w: el.clientWidth, cardW: cardH * 0.7, cardH }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visible = useMemo(() => groups.map((g) => g.filter((c) => c !== hidden)).filter((g) => g.length), [groups, hidden]);
  const shown = useMemo(() => (drag ? place(without(visible, drag.id), drag.id, drag.slot) : visible), [visible, drag]);
  const l = useMemo(() => layout(shown, dims.w, dims.cardW), [shown, dims]);
  const order = shown.flat();

  // Handlers live in a ref so cards keep stable props and only re-render when their own spot changes.
  const api = useRef<CardApi>(null!);
  api.current = {
    move(c, x, point) {
      onHoverDiscard?.(canDiscard && onTable(point));
      const rest = without(visible, c);
      const slots = slotsFor(rest, layout(rest, dims.w, dims.cardW));
      if (!slots.length) return;
      const slot = nearest(slots, x);
      setDrag((d) => (d?.id === c && sameSlot(d.slot, slot) ? d : { id: c, slot }));
    },
    drop(c, x, point) {
      onHoverDiscard?.(false);
      const target = drag?.id === c ? drag.slot : null;
      setDrag(null);
      if (canDiscard && onTable(point)) return "discard";
      const rest = without(visible, c);
      const slots = slotsFor(rest, layout(rest, dims.w, dims.cardW));
      const slot = target ?? (slots.length ? nearest(slots, x) : null);
      if (slot) {
        const next = place(rest, c, slot);
        if (hidden && groups.some((g) => g.includes(hidden))) next.push([hidden]);
        setGroups(next);
      }
      play("select");
      return "stay";
    },
    discardTarget() {
      const pile = document.getElementById("discard-drop")?.getBoundingClientRect();
      const me = box.current?.getBoundingClientRect();
      if (!pile || !me) return null;
      return { x: pile.left - me.left, y: pile.top - (me.bottom - 4 - dims.cardH), scale: pile.height / dims.cardH };
    },
    discard: onDiscard,
    pick: (c) => onPick?.(c),
  };

  return (
    <div ref={box} className={`relative h-full w-full rounded-t-3xl transition-colors duration-300 ${glow ? "bg-gradient-to-t from-amber-300/20 to-transparent" : ""}`}>
      {order.map((c, i) => (
        <HandCard
          key={c}
          id={c}
          left={l.pos.get(c) ?? 0}
          z={drag?.id === c ? 300 : i + 1}
          locked={locked === c}
          tiplu={tiplu}
          cardH={dims.cardH}
          dealFrom={deal ? { x: dims.w / 2 - dims.cardW / 2, delay: i * 0.035 } : undefined}
          pickMode={!!picking}
          picked={!!picking?.has(c)}
          api={api}
        />
      ))}
    </div>
  );
}

const HandCard = memo(function HandCard({
  id,
  left,
  z,
  locked,
  tiplu,
  cardH,
  dealFrom,
  pickMode,
  picked,
  api,
}: {
  id: CardId;
  left: number;
  z: number;
  locked: boolean;
  tiplu: CardId | null;
  cardH: number;
  dealFrom?: { x: number; delay: number };
  pickMode: boolean;
  picked: boolean;
  api: React.RefObject<CardApi>;
}) {
  const x = useMotionValue(dealFrom ? dealFrom.x : left);
  const y = useMotionValue(dealFrom ? -cardH * 2.4 : -cardH * 0.8);
  const rotate = useMotionValue(dealFrom ? 160 : 0);
  const scale = useMotionValue(1);
  const opacity = useMotionValue(0);
  const busy = useRef(true);
  const sizeTo = useRef(1);
  const leftNow = useRef(left);
  leftNow.current = left;

  // Entry: dealt cards fly from the centre, newly drawn cards drop in from above.
  useEffect(() => {
    const d = dealFrom?.delay ?? 0;
    const opts = dealFrom ? ({ delay: d, type: "spring", stiffness: 240, damping: 26 } as const) : SLIDE;
    animate(opacity, 1, { delay: d, duration: 0.18 });
    animate(rotate, 0, opts);
    animate(x, leftNow.current, opts);
    animate(y, 0, {
      ...opts,
      onComplete: () => {
        busy.current = false;
        animate(x, leftNow.current, SLIDE);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!busy.current) animate(x, left, SLIDE);
  }, [left, x]);
  // Cards chosen for a Show pop up out of the hand.
  useEffect(() => {
    if (!busy.current) animate(y, picked ? -cardH * 0.22 : 0, SLIDE);
  }, [picked, y, cardH]);

  return (
    <motion.div
      drag={!pickMode}
      onTap={() => pickMode && api.current.pick(id)}
      dragMomentum={false}
      dragElastic={0}
      onDragStart={() => {
        busy.current = true;
        sizeTo.current = 1.1;
        animate(scale, 1.1, { duration: 0.12 });
        animate(rotate, -3, { duration: 0.12 });
      }}
      onDrag={(_, info) => {
        api.current.move(id, x.get(), info.point);
        // Shrink a little over the table to show it will be thrown.
        const target = onTable(info.point) ? 0.85 : 1.1;
        if (sizeTo.current !== target) {
          sizeTo.current = target;
          animate(scale, target, { duration: 0.15 });
        }
      }}
      onDragEnd={(_, info) => {
        const where = api.current.drop(id, x.get(), info.point);
        if (where === "discard") {
          const t = api.current.discardTarget();
          if (!t) return api.current.discard(id);
          // Fly onto the pile, then hand the card to the server.
          animate(rotate, 0, { duration: 0.18 });
          animate(scale, t.scale, { duration: 0.18 });
          animate(x, t.x, { duration: 0.18, ease: "easeOut" });
          animate(y, t.y, { duration: 0.18, ease: "easeOut", onComplete: () => api.current.discard(id) });
          return;
        }
        // The new spot arrives with the next render; the left effect slides the card there.
        busy.current = false;
        animate(scale, 1, { duration: 0.15 });
        animate(rotate, 0, { duration: 0.15 });
        animate(y, 0, SLIDE);
        animate(x, leftNow.current, SLIDE);
      }}
      style={{ x, y, rotate, scale, opacity, zIndex: z, touchAction: "none", transformOrigin: "top left", willChange: "transform" }}
      className="absolute bottom-1 left-0 cursor-grab active:cursor-grabbing"
    >
      <PlayingCard id={id} tiplu={tiplu} selected={picked} />
      {locked && <div className="absolute inset-x-0 -top-0.5 rounded-t bg-sindoor px-0.5 text-center text-[9px] font-bold leading-tight text-white">PICKED</div>}
    </motion.div>
  );
});
