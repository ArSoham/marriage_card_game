"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";
import type { RoomView } from "@/lib/game/view";
import { THROWABLES, throwableOf } from "@/lib/stickers";
import type { Reaction } from "@/lib/server/store";
import { Avatar } from "./Avatar";

export type Pos = { x: number; y: number };
const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);

// Pops up next to a player's avatar: pick something to throw at them.
export function ThrowMenu({ name, pos, onThrow, onClose }: { name: string; pos: Pos; onThrow: (id: string) => void; onClose: () => void }) {
  const below = pos.y < 40;
  const side = pos.x < 25 ? { left: "2%" } : pos.x > 75 ? { right: "2%" } : { left: `${pos.x}%`, transform: "translateX(-50%)" };
  return (
    <>
      <div className="fixed inset-0 z-[54]" onClick={onClose} />
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.6, opacity: 0 }}
        className="absolute z-[55] w-[min(70vw,300px)] rounded-3xl border-2 border-amber-300/70 bg-gradient-to-br from-[#14533a] to-[#0a2e20] p-2 shadow-2xl"
        style={{ ...side, top: below ? `${pos.y + 22}%` : undefined, bottom: below ? undefined : `${100 - pos.y + 4}%` }}
      >
        <div className="mb-1 flex items-center justify-between px-1">
          <span className="font-display text-sm font-extrabold">Throw at {name}! 🎯</span>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-white/20">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {THROWABLES.map((t) => (
            <motion.button
              key={t.id}
              whileTap={{ scale: 0.8, rotate: -15 }}
              whileHover={{ scale: 1.15 }}
              onClick={() => (onThrow(t.id), onClose())}
              className="grid aspect-square place-items-center rounded-xl bg-white/15 text-2xl"
              title={t.name}
            >
              {t.emoji}
            </motion.button>
          ))}
        </div>
      </motion.div>
    </>
  );
}

// An emoji flying across the table, spinning, then splatting on the target's avatar.
export function FlyingThrow({ reaction, from, to }: { reaction: Reaction; from: Pos; to: Pos }) {
  const t = throwableOf(reaction.kind);
  if (!t) return null;
  const peak = Math.max(4, Math.min(from.y, to.y) - 18);
  return (
    <motion.div
      className="pointer-events-none absolute z-[45] -translate-x-1/2 -translate-y-1/2 text-4xl drop-shadow-[0_4px_4px_rgba(0,0,0,0.5)]"
      initial={{ left: `${from.x}%`, top: `${from.y}%`, scale: 0.6, rotate: 0, opacity: 1 }}
      animate={{
        left: [`${from.x}%`, `${(from.x + to.x) / 2}%`, `${to.x}%`, `${to.x}%`, `${to.x}%`],
        top: [`${from.y}%`, `${peak}%`, `${to.y}%`, `${to.y}%`, `${to.y}%`],
        scale: [0.6, 1.5, 1.1, 1.9, 1.7],
        rotate: [0, 360, 720, 700, 720],
        opacity: [1, 1, 1, 1, 0],
      }}
      transition={{ duration: 2.6, times: [0, 0.22, 0.38, 0.48, 1], ease: "easeOut" }}
    >
      {t.emoji}
      <motion.span
        className="absolute left-1/2 top-1/2 -z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 0, 1.6, 0], opacity: [0, 0, 0.8, 0] }}
        transition={{ duration: 1.4, times: [0, 0.6, 0.75, 1] }}
      />
    </motion.div>
  );
}

type Tab = "points" | "rules";

// Scores, Marriage points table, Maal, move history and rules in one sheet.
export function TableSheet({ view, onClose, initial = "points" }: { view: RoomView; onClose: () => void; initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  const tabs: [Tab, string][] = [
    ["points", "🏆 Points"],
    ["rules", "📖 Rules"],
  ];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-2" onClick={onClose}>
      <motion.div
        initial={{ y: 30, rotate: -1 }}
        animate={{ y: 0, rotate: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-amber-300/50 bg-[#0d3324] shadow-2xl"
      >
        <div className="flex items-center gap-1 overflow-x-auto bg-black/25 p-1.5 no-scrollbar">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-full px-3 py-1.5 font-display text-sm font-extrabold transition ${tab === id ? "bg-marigold text-ink shadow-[0_3px_0_#b77d06]" : "text-white/70 hover:bg-white/10"}`}
            >
              {label}
            </button>
          ))}
          <button onClick={onClose} className="ml-auto shrink-0 rounded-full p-2 hover:bg-white/10" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-3 text-sm">
          {tab === "points" && <PointsTable view={view} />}
          {tab === "rules" && <Rules view={view} />}
        </div>
      </motion.div>
    </motion.div>
  );
}

// The Marriage table: one row per round, a column per player, running total at the bottom.
export function PointsTable({ view }: { view: RoomView }) {
  const players = view.seats;
  const rows = view.history;
  return (
    <div className="overflow-x-auto no-scrollbar">
      <table className="w-full min-w-[320px] border-separate border-spacing-0 text-center">
        <thead>
          <tr>
            <th className="sticky left-0 bg-[#0d3324] px-1 py-1 text-left text-xs uppercase text-white/50">Round</th>
            {players.map((p) => (
              <th key={p.playerId} className="px-1 py-1">
                <div className="flex flex-col items-center gap-0.5">
                  <Avatar id={p.avatar} size={26} />
                  <span className="max-w-[70px] truncate text-xs font-bold">{p.nickname}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={players.length + 1} className="py-4 text-white/50">
                No rounds finished yet. Points show up here after each round.
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={r.round} className="odd:bg-white/5">
              <td className="sticky left-0 bg-inherit px-1 py-1.5 text-left font-bold text-white/70">R{r.round}</td>
              {players.map((p) => {
                const d = r.deltas[p.playerId];
                return (
                  <td key={p.playerId} className="px-1 py-1.5">
                    {d === undefined ? (
                      <span className="text-white/30">–</span>
                    ) : (
                      <span className={`font-display text-base font-extrabold ${d >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                        {fmt(d)}
                        {r.winnerId === p.playerId && " 👑"}
                      </span>
                    )}
                    {r.maal[p.playerId] ? <div className="text-[10px] text-white/50">maal {r.maal[p.playerId]}</div> : null}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td className="sticky left-0 bg-[#0d3324] px-1 py-2 text-left font-display font-extrabold text-marigold">Total</td>
            {players.map((p) => (
              <td key={p.playerId} className="px-1 py-2">
                <span className="rounded-full bg-marigold px-2 py-0.5 font-display text-base font-extrabold text-ink">{fmt(p.score)}</span>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Rules({ view }: { view: RoomView }) {
  const sc = view.settings.scoring;
  const t = sc.tunnela;
  return (
    <div className="space-y-3 text-white/85">
      <section>
        <p className="font-display text-lg font-extrabold text-amber-300">How a round goes</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>3 decks, 156 cards, no printed jokers. Everyone gets 21 cards.</li>
          <li>Dealt a tunnela (3 identical cards)? Expose it before your first draw to earn tunnela points ({t.normal} for a normal one). Hidden tunnelas earn nothing.</li>
          <li>Your turn: drag a card from the deck or the discard pile into your hand, then drag one card anywhere onto the table to throw it. You can&apos;t throw back the card you just picked up.</li>
          <li>Press Show and pick the cards: 3 pure sequences or tunnelas (or 7 dublees) to see the Maal. The first to show picks the Tiplu at random.</li>
          <li>After seeing, make 4 more 3-card melds and throw your last card to go out (or complete an 8th dublee). After seeing you can&apos;t pick up a discarded wild card.</li>
        </ul>
      </section>
      <section>
        <p className="font-display text-lg font-extrabold text-amber-300">Melds (always 3 cards)</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Pure sequence</b>: 3 in a row, same suit, no wild card. Ace is high or low, never K-A-2.</li>
          <li><b>Tunnela</b>: 3 identical cards. <b>Trial</b>: same rank, 3 different suits.</li>
          <li>After seeing: <b>dirty sequence / trial</b> = 2 cards plus a wild card. Wild cards can&apos;t make tunnelas or dublees.</li>
        </ul>
      </section>
      <section>
        <p className="font-display text-lg font-extrabold text-amber-300">Maal</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Tiplu</b> is the hidden card; <b>Poplu</b> is one above it, <b>Jhiplu</b> one below (same suit; Ace sits above King).</li>
          <li>The Tiplu&apos;s rank in other suits are <b>ordinary jokers</b>: wild, no points.</li>
          <li>Tiplu {sc.tiplu[0]} (two: {sc.tiplu[1]}) · Poplu/Jhiplu {sc.popluJhiplu.join(" / ")} · Marriage (Jhiplu+Tiplu+Poplu) {sc.marriage[0]}, two {sc.marriage[1]}.</li>
          <li>Exposed tunnelas: normal {t.normal}, joker {t.joker}, tiplu {t.tiplu}, poplu {t.poplu}, jhiplu {t.jhiplu}.</li>
        </ul>
      </section>
      <section>
        <p className="font-display text-lg font-extrabold text-amber-300">Points</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Only players who have seen score their Maal and tunnelas.</li>
          <li>Everyone settles Maal differences with everyone else.</li>
          <li>The winner gets {sc.outSeen} from each seen player and {sc.outUnseen} from each unseen one (+{sc.dubleeBonus} each when going out with 8 dublees).</li>
          <li>Murder mode: the Maal of players who haven&apos;t seen doesn&apos;t count at all.</li>
        </ul>
      </section>
    </div>
  );
}
