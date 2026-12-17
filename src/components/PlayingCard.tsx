"use client";

import { CardId, isMan, maalRole, parseCard, RANK_LABEL, SUIT_SYMBOL } from "@/lib/game/cards";

const RED = new Set(["H", "D"]);
const ROLE_TAG = { tiplu: "T", poplu: "P", jhiplu: "J", alter: "A", man: "M", joker: "★" } as const;

interface Props {
  id: CardId;
  tiplu?: CardId | null;
  selected?: boolean;
  dim?: boolean;
  size?: "hand" | "mini" | "pile";
  className?: string;
}

// A cream playing card; Maal/joker cards get a marigold corner tag for seen players.
export function PlayingCard({ id, tiplu, selected, dim, size = "hand", className = "" }: Props) {
  const c = parseCard(id);
  const role = maalRole(id, tiplu ?? null);
  const color = RED.has(c.suit) ? "text-sindoor" : "text-ink";
  const h = size === "mini" ? "var(--mini-h)" : "var(--card-h)";
  if (isMan(id)) return <ManCard h={h} selected={selected} dim={dim} seen={!!tiplu} className={className} />;
  return (
    <div
      className={`relative shrink-0 rounded-[9%/6%] border bg-cream shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${color} ${
        selected ? "border-marigold ring-2 ring-marigold" : "border-black/15"
      } ${dim ? "brightness-75" : ""} ${className}`}
      style={{ height: h, width: `calc(${h} * 0.7)` }}
    >
      <div className="absolute left-[7%] top-[3%] flex flex-col items-center leading-none" style={{ fontSize: `calc(${h} * 0.22)` }}>
        <span className="font-display font-extrabold tracking-tighter">{RANK_LABEL[c.rank]}</span>
        <span style={{ fontSize: `calc(${h} * 0.17)` }}>{SUIT_SYMBOL[c.suit]}</span>
      </div>
      <div className="absolute bottom-[6%] right-[9%] leading-none opacity-90" style={{ fontSize: `calc(${h} * 0.36)` }}>
        {SUIT_SYMBOL[c.suit]}
      </div>
      {role && (
        <div
          className={`absolute right-[4%] top-[3%] rounded-full px-[0.35em] font-display font-extrabold leading-tight text-white ${
            role === "joker" ? "bg-felt-600" : "bg-marigold-dark"
          }`}
          style={{ fontSize: `calc(${h} * 0.13)` }}
          title={role}
        >
          {ROLE_TAG[role]}
        </div>
      )}
    </div>
  );
}

// Printed joker ("Man" card): an original jester drawing.
function ManCard({ h, selected, dim, seen, className }: { h: string; selected?: boolean; dim?: boolean; seen: boolean; className: string }) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[9%/6%] border bg-cream shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${
        selected ? "border-marigold ring-2 ring-marigold" : "border-black/15"
      } ${dim ? "brightness-75" : ""} ${className}`}
      style={{ height: h, width: `calc(${h} * 0.7)` }}
    >
      <div className="absolute left-[8%] top-[3%] font-display font-extrabold leading-none text-sindoor" style={{ fontSize: `calc(${h} * 0.13)`, writingMode: "vertical-rl" }}>
        MAN
      </div>
      <svg viewBox="0 0 40 50" className="absolute bottom-[4%] right-[4%]" style={{ width: "70%" }} aria-hidden>
        <path d="M8 18 L4 4 L14 12 L20 2 L26 12 L36 4 L32 18 Z" fill="#c8282d" stroke="#7c1d22" strokeWidth="1" />
        <circle cx="4" cy="4" r="2.5" fill="#f3b229" />
        <circle cx="20" cy="2.5" r="2.5" fill="#f3b229" />
        <circle cx="36" cy="4" r="2.5" fill="#f3b229" />
        <circle cx="20" cy="30" r="12" fill="#fcd9b0" stroke="#7c1d22" strokeWidth="1" />
        <circle cx="16" cy="28" r="1.6" fill="#1d1a16" />
        <circle cx="24" cy="28" r="1.6" fill="#1d1a16" />
        <path d="M14 34 Q20 40 26 34" stroke="#c8282d" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M8 44 L12 50 L28 50 L32 44 Z" fill="#146b47" />
      </svg>
      {seen && (
        <div className="absolute right-[4%] top-[3%] rounded-full bg-marigold-dark px-[0.35em] font-display font-extrabold leading-tight text-white" style={{ fontSize: `calc(${h} * 0.13)` }}>
          M
        </div>
      )}
    </div>
  );
}

export function CardBack({ size = "pile", className = "" }: { size?: "hand" | "mini" | "pile"; className?: string }) {
  const h = size === "mini" ? "var(--mini-h)" : "var(--card-h)";
  return (
    <div
      className={`card-back shrink-0 rounded-[9%/6%] shadow-[0_2px_6px_rgba(0,0,0,0.4)] ${className}`}
      style={{ height: h, width: `calc(${h} * 0.7)` }}
    />
  );
}

// Compact text chip of a meld, like "♥ 7 8 9".
export function MeldChip({ cards, tiplu, exposed }: { cards: CardId[]; tiplu?: CardId | null; exposed?: boolean }) {
  return (
    <div className={`flex items-center gap-0.5 rounded-md bg-cream px-1 py-0.5 text-[11px] font-extrabold leading-none shadow ${exposed ? "ring-1 ring-marigold" : ""}`}>
      {cards.map((id) => {
        if (isMan(id)) return <span key={id}>🃏</span>;
        const c = parseCard(id);
        const role = maalRole(id, tiplu ?? null);
        return (
          <span key={id} className={`${RED.has(c.suit) ? "text-sindoor" : "text-ink"} ${role ? "underline decoration-marigold-dark decoration-2" : ""}`}>
            {RANK_LABEL[c.rank]}
            {SUIT_SYMBOL[c.suit]}
          </span>
        );
      })}
    </div>
  );
}
