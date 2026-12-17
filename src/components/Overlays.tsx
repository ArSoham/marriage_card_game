"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Crown, Maximize2, Minimize2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CardId, cardLabel, parseCard, SUIT_SYMBOL } from "@/lib/game/cards";
import { MELD_LABEL } from "@/lib/game/melds";
import type { RoomView } from "@/lib/game/view";
import { QUICK_CHATS, STICKERS } from "@/lib/stickers";
import { Avatar } from "./Avatar";
import { CardBack, MeldChip, PlayingCard } from "./PlayingCard";
import { StickerFace } from "./StickerFace";

export async function enterFullscreen() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    if (!document.fullscreenElement) await (el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.());
  } catch {}
  try {
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch {
    // Orientation lock is unsupported on many browsers (e.g. iOS): the rotate hint covers it.
  }
}

export async function toggleFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen?.().catch(() => {});
  else await enterFullscreen();
}

export const fullscreenSupported = () =>
  typeof document !== "undefined" &&
  !!(document.documentElement.requestFullscreen || (document.documentElement as { webkitRequestFullscreen?: unknown }).webkitRequestFullscreen);

// Round fullscreen toggle; iPhones have no fullscreen API, so it explains "Add to Home Screen" instead.
export function FullscreenButton() {
  const [supported, setSupported] = useState(true);
  const [standalone, setStandalone] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    setSupported(fullscreenSupported());
    setStandalone(window.matchMedia?.("(display-mode: standalone), (display-mode: fullscreen)").matches);
    const on = () => setIsFull(!!document.fullscreenElement);
    on();
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if (!supported && standalone) return null;
  return (
    <div className="relative">
      <button
        onClick={() => (supported ? toggleFullscreen() : setHint((v) => !v))}
        className="grid h-9 w-9 place-items-center rounded-full bg-cream/10"
        aria-label={isFull ? "Exit fullscreen" : "Fullscreen"}
      >
        {isFull ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
      <AnimatePresence>
        {hint && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            onClick={() => setHint(false)}
            className="absolute right-0 top-11 z-[95] w-64 rounded-xl bg-cream p-3 text-left text-sm font-bold text-ink shadow-xl"
          >
            iPhone ma fullscreen: Safari ko <span className="text-sindoor">Share ⬆</span> thicha, <span className="text-sindoor">Add to Home Screen</span> gara, ani
            tyo icon bata khola.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function usePortrait() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait) and (max-width: 900px)");
    const update = () => setPortrait(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return portrait;
}

export function RotateOverlay({ onDismiss }: { onDismiss: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-6 bg-felt-900/95 p-8 text-center">
      <motion.svg width="120" height="120" viewBox="0 0 120 120" animate={{ rotate: [0, 0, -90, -90, 0] }} transition={{ duration: 2.6, repeat: Infinity, times: [0, 0.2, 0.5, 0.8, 1] }}>
        <rect x="38" y="14" width="44" height="92" rx="8" fill="#fbf6e9" stroke="#f3b229" strokeWidth="4" />
        <rect x="44" y="24" width="32" height="68" rx="3" fill="#146b47" />
        <text x="60" y="64" textAnchor="middle" fontSize="20" fill="#c8282d">♥</text>
        <circle cx="60" cy="99" r="3" fill="#c98a0c" />
      </motion.svg>
      <h2 className="font-display text-3xl font-extrabold text-marigold">Phone lai horizontal gara hai!</h2>
      <p className="max-w-xs text-cream/80">Table ramro sanga dekhna phone ghumau (landscape).</p>
      <div className="flex flex-col gap-3">
        {fullscreenSupported() && (
          <button onClick={enterFullscreen} className="flex items-center justify-center gap-2 rounded-xl bg-marigold px-6 py-3 font-display text-lg font-extrabold text-ink">
            <Maximize2 className="h-5 w-5" /> Fullscreen ma khel
          </button>
        )}
        <button onClick={onDismiss} className="rounded-xl bg-cream/10 px-6 py-3 font-bold text-cream/80">
          Portrait mai thik chha
        </button>
      </div>
    </motion.div>
  );
}

export function TipluPicker({ count, onPick, busy }: { count: number; onPick: (i: number) => void; busy: boolean }) {
  const shown = Math.min(count, 24);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/70 p-4">
      <h2 className="font-display text-2xl font-extrabold text-marigold sm:text-3xl">Tiplu chhana!</h2>
      <p className="text-center text-sm text-cream/80">Pick one card from the stock. It becomes the Tiplu and slides under the stock.</p>
      <div className="flex max-w-3xl flex-wrap justify-center gap-1.5 [--mini-h:56px] sm:[--mini-h:72px]">
        {Array.from({ length: shown }, (_, i) => (
          <motion.button
            key={i}
            disabled={busy}
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: i * 0.02 }}
            whileHover={{ y: -8 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onPick(Math.floor((i * count) / shown))}
          >
            <CardBack size="mini" />
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}

export function TipluReveal({ tiplu, onClose }: { tiplu: CardId; onClose: () => void }) {
  const c = parseCard(tiplu);
  const up = (c.rank % 13) + 1;
  const down = ((c.rank + 11) % 13) + 1;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-black/70 p-4">
      <h2 className="font-display text-3xl font-extrabold text-marigold">Maal dekhiyo!</h2>
      <div className="flex items-end gap-3 [--card-h:110px]">
        {[
          [`${c.suit}-${down}-0`, "Jhiplu"],
          [tiplu, "Tiplu"],
          [`${c.suit}-${up}-0`, "Poplu"],
        ].map(([id, label], i) => (
          <motion.div key={label} initial={{ rotateY: 90, y: 20 }} animate={{ rotateY: 0, y: i === 1 ? -12 : 0 }} transition={{ delay: 0.15 * i, type: "spring" }} className="flex flex-col items-center gap-1">
            <PlayingCard id={id} tiplu={tiplu} />
            <span className="font-display font-bold">{label}</span>
          </motion.div>
        ))}
      </div>
      <p className="max-w-sm text-center text-sm text-cream/80">
        The same-colour {cardLabel(tiplu).replace(SUIT_SYMBOL[c.suit], "")} is the Alter (A); other-colour ones are ordinary jokers (★). Man cards (M) are wild too.
      </p>
      <button className="rounded-xl bg-marigold px-6 py-2.5 font-bold text-ink">Thik chha</button>
    </motion.div>
  );
}

const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function ResultModal({ view, isHost, onNext, onLobby, busy }: { view: RoomView; isHost: boolean; onNext: () => void; onLobby: () => void; busy: boolean }) {
  const r = view.result!;
  const winner = r.players.find((p) => p.playerId === r.winnerId);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-2">
      {winner && <Confetti />}
      <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} className="relative flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-marigold/50 bg-felt-800 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-cream/10 px-4 py-3">
          {winner ? (
            <>
              <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 1.4 }}>
                <Avatar id={winner.avatar} size={48} ring="ring-4 ring-marigold" />
              </motion.div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-2xl font-extrabold text-marigold">{winner.nickname} jityo! 🎉</div>
                <div className="text-sm text-cream/70">
                  Round {r.round} · {r.byDublees ? "8 Dublees" : "Went out"} · <span className="capitalize">{r.mode}</span>
                  {r.tiplu && <> · Tiplu {cardLabel(r.tiplu)}</>}
                </div>
              </div>
            </>
          ) : (
            <div className="font-display text-2xl font-extrabold">Round {r.round} ended: no winner</div>
          )}
        </div>
        <div className="no-scrollbar flex-1 overflow-y-auto px-2 py-2 sm:px-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-cream/50">
                <th className="py-1 pl-1">Player</th>
                <th>Maal</th>
                <th className="hidden sm:table-cell">Details</th>
                <th className="text-right">Round</th>
                <th className="pr-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {r.players.map((p) => (
                <tr key={p.playerId} className={`border-t border-cream/10 ${p.playerId === r.winnerId ? "bg-marigold/10" : ""}`}>
                  <td className="py-2 pl-1">
                    <div className="flex items-center gap-2">
                      <Avatar id={p.avatar} size={30} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 truncate font-bold">
                          {p.playerId === r.winnerId && <Crown className="h-3.5 w-3.5 text-marigold" />}
                          {p.nickname}
                        </div>
                        <div className={`text-[10px] font-bold uppercase ${p.seen ? "text-emerald-300" : "text-cream/40"}`}>{p.seen ? "Seen" : "Unseen"}</div>
                      </div>
                    </div>
                  </td>
                  <td className="font-display text-lg font-bold">
                    {p.maal + p.tunnelaPoints}
                    {p.rawMaal !== p.maal && <span className="ml-1 text-xs text-cream/40 line-through">{p.rawMaal}</span>}
                  </td>
                  <td className="hidden max-w-[220px] text-xs text-cream/70 sm:table-cell">{p.breakdown.join(" · ") || "No maal"}</td>
                  <td className={`text-right font-display text-lg font-extrabold ${p.delta >= 0 ? "text-emerald-300" : "text-red-300"}`}>{fmt(p.delta)}</td>
                  <td className="pr-1 text-right font-display text-lg font-bold">{fmt(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {winner?.finalMelds && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <span className="text-xs text-cream/60">Winning hand:</span>
              {[...winner.shown, ...winner.finalMelds].map((m, i) => (
                <span key={i} title={MELD_LABEL[m.kind]}>
                  <MeldChip cards={m.cards} tiplu={r.tiplu} />
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-2 border-t border-cream/10 p-3">
          {isHost ? (
            <>
              <button disabled={busy} onClick={onNext} className="flex-1 rounded-xl bg-marigold py-3 font-display text-lg font-extrabold text-ink shadow-[0_4px_0_var(--color-marigold-dark)] active:translate-y-1 active:shadow-none">
                NEXT ROUND
              </button>
              <button disabled={busy} onClick={onLobby} className="flex-1 rounded-xl bg-cream/15 py-3 font-display text-lg font-extrabold">
                RETURN TO LOBBY
              </button>
            </>
          ) : (
            <p className="flex-1 py-2 text-center font-bold text-cream/70">Host le next round start garna parkhi…</p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function Confetti() {
  const colors = ["#f3b229", "#c8282d", "#fbf6e9", "#22c55e", "#3b82f6"];
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <motion.div
          key={i}
          className="absolute top-0 h-3 w-2 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length] }}
          initial={{ y: -20, rotate: 0, opacity: 1 }}
          animate={{ y: "100vh", rotate: 360 + i * 40, opacity: 0.6 }}
          transition={{ duration: 2.2 + (i % 5) * 0.3, delay: (i % 7) * 0.12, ease: "easeIn" }}
        />
      ))}
    </div>
  );
}

export function InfoSheet({ view, onClose }: { view: RoomView; onClose: () => void }) {
  const sc = view.settings.scoring;
  const g = view.game;
  const maal = view.me?.maal;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-2" onClick={onClose}>
      <motion.div initial={{ y: 20 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()} className="no-scrollbar relative max-h-full w-full max-w-2xl overflow-y-auto rounded-2xl bg-felt-800 p-4 shadow-2xl">
        <button onClick={onClose} className="absolute right-2 top-2 rounded-full p-2 hover:bg-cream/10" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-display text-xl font-bold text-marigold">Scoreboard</h3>
            {[...view.seats]
              .sort((a, b) => b.score - a.score)
              .map((s) => (
                <div key={s.playerId} className="flex items-center gap-2 border-b border-cream/10 py-1.5">
                  <Avatar id={s.avatar} size={26} />
                  <span className="flex-1 truncate font-bold">{s.nickname}</span>
                  <span className="font-display text-lg font-bold">{fmt(s.score)}</span>
                </div>
              ))}
            <h3 className="mb-1 mt-4 font-display text-xl font-bold text-marigold">Maal</h3>
            {g?.tiplu ? (
              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2 [--mini-h:56px]">
                  <PlayingCard id={g.tiplu} tiplu={g.tiplu} size="mini" />
                  <div>
                    <div>
                      Tiplu <b>{cardLabel(g.tiplu)}</b>
                    </div>
                    <div className="text-cream/70">Your maal: {maal?.points ?? 0} pts</div>
                  </div>
                </div>
                {maal?.lines.map((l) => <div key={l} className="text-cream/80">• {l}</div>)}
              </div>
            ) : (
              <p className="text-sm text-cream/60">{g?.tipluChosen ? "Show 3 sequences / tunnelas (or 7 dublees) to see the Tiplu." : "Tiplu not chosen yet."}</p>
            )}
          </div>
          <div className="text-sm">
            <h3 className="mb-2 font-display text-xl font-bold text-marigold">
              Rules · <span className="capitalize">{view.settings.mode}</span>
            </h3>
            <ul className="space-y-1 text-cream/80">
              <li>Tiplu: {sc.tiplu.join(" / ")} · Poplu/Jhiplu: {sc.popluJhiplu.join(" / ")}</li>
              <li>Alter: {sc.alter.join(" / ")} · Man: {sc.man.join(" / ")}</li>
              <li>Marriage: {sc.marriage[0]} · Two marriages: {sc.marriage[1]}</li>
              <li>
                Tunnela: normal {sc.tunnela.normal}, joker {sc.tunnela.joker}, poplu/jhiplu {sc.tunnela.poplu}/{sc.tunnela.jhiplu}, alter {sc.tunnela.alter}, man {sc.tunnela.man}
              </li>
              <li>Winner gets {sc.outSeen} from each seen, {sc.outUnseen} from each unseen player</li>
              <li>8 Dublee bonus: {sc.dubleeBonus} · Man cards: {view.settings.manCards ? "on" : "off"}</li>
            </ul>
            <h4 className="mb-1 mt-3 font-display text-lg font-bold">How to play</h4>
            <ul className="space-y-1 text-cream/70">
              <li>Tap the stock or discard pile to draw, select a card, then Discard.</li>
              <li>Before your first draw you can expose Tunnelas (3 identical cards) for points.</li>
              <li>Show 3 pure sequences / tunnelas, or 7 dublees, to see the Tiplu.</li>
              <li>After seeing, arrange the rest into sequences (3+ cards), trials and tunnelas, using jokers, and Finish. Dublee players finish with an 8th dublee.</li>
              <li>Wild after seeing: Tiplu, Poplu, Jhiplu, Alter (same rank and colour), ordinary jokers (same rank, other colour) and Man cards. Jokers can&apos;t complete a dublee.</li>
              <li>Drag cards to rearrange; tap several to select a combination.</li>
            </ul>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function StickerPanel({ onSend, onClose }: { onSend: (kind: string) => void; onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="absolute right-1 top-12 z-[55] w-[min(92vw,420px)] rounded-2xl border border-cream/15 bg-felt-900/95 p-2 shadow-2xl">
      <div className="grid grid-cols-6 gap-1">
        {STICKERS.map((s) => (
          <button key={s.id} onClick={() => (onSend(s.id), onClose())} className="flex flex-col items-center rounded-xl p-1 hover:bg-cream/10">
            <StickerFace face={s.face} size={36} />
            <span className="text-center text-[9px] font-bold leading-tight">{s.text}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {QUICK_CHATS.map((t, i) => (
          <button key={t} onClick={() => (onSend(`chat:${i}`), onClose())} className="rounded-full bg-cream/10 px-2.5 py-1 text-xs font-bold hover:bg-cream/20">
            {t}
          </button>
        ))}
      </div>
    </motion.div>
  );
}

export function ReactionBubble({ reaction, below }: { reaction?: { id: number; kind: string }; below?: boolean }) {
  const kind = reaction?.kind;
  const sticker = kind && STICKERS.find((s) => s.id === kind);
  const chat = kind?.startsWith("chat:") ? QUICK_CHATS[Number(kind.slice(5))] : null;
  return (
    <AnimatePresence>
      {kind && (
        <motion.div
          key={reaction!.id}
          initial={{ scale: 0, y: 10, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1, rotate: [0, -6, 6, 0] }}
          exit={{ scale: 0.6, opacity: 0 }}
          className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 ${below ? "top-full mt-1" : "bottom-full mb-1"}`}
        >
          {sticker ? (
            <div className="flex flex-col items-center rounded-2xl bg-cream px-2 py-1 text-ink shadow-xl">
              <StickerFace face={sticker.face} size={44} />
              <span className="whitespace-nowrap font-display text-sm font-extrabold text-sindoor">{sticker.text}</span>
            </div>
          ) : (
            <div className="whitespace-nowrap rounded-2xl bg-cream px-3 py-1.5 font-bold text-ink shadow-xl">{chat}</div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

