"use client";

import { CardId, isMan, maalRole, parseCard, RANK_LABEL, Suit } from "@/lib/game/cards";

const RED = new Set(["H", "D"]);
// Each special card gets its own colour so Maal is readable at a glance.
export const ROLE_STYLE = {
  tiplu: { tag: "T", name: "Tiplu", color: "#f5b301", ring: "#f5b301" },
  poplu: { tag: "P", name: "Poplu", color: "#f97316", ring: "#f97316" },
  jhiplu: { tag: "J", name: "Jhiplu", color: "#0ea5e9", ring: "#0ea5e9" },
  alter: { tag: "A", name: "Alter", color: "#a855f7", ring: "#a855f7" },
  joker: { tag: "★", name: "Joker", color: "#10b981", ring: "#10b981" },
  man: { tag: "M", name: "Man", color: "#e11d48", ring: "#e11d48" },
} as const;
const INK = { red: "#c4161c", black: "#151515" };
const SERIF = "Georgia, 'Times New Roman', serif";
type PlainSuit = Exclude<Suit, "M">;

// Suit shapes drawn in a 100×100 box, so every phone renders the same card.
const SUIT_PATH: Record<PlainSuit, string> = {
  H: "M50 90 C22 68 4 50 4 30 C4 14 16 4 29 4 C39 4 46 10 50 19 C54 10 61 4 71 4 C84 4 96 14 96 30 C96 50 78 68 50 90Z",
  D: "M50 2 Q68 27 88 50 Q68 73 50 98 Q32 73 12 50 Q32 27 50 2Z",
  S: "M50 3 C62 22 95 40 95 62 C95 77 83 86 71 86 C62 86 56 82 53 76 C54 86 58 93 66 98 L34 98 C42 93 46 86 47 76 C44 82 38 86 29 86 C17 86 5 77 5 62 C5 40 38 22 50 3Z",
  C: "M50 6 A21 21 0 0 1 66 41 A21 21 0 1 1 55 72 C56 84 60 92 68 98 L32 98 C40 92 44 84 45 72 A21 21 0 1 1 34 41 A21 21 0 0 1 50 6Z",
};

function Pip({ suit, x, y, size, flip }: { suit: PlainSuit; x: number; y: number; size: number; flip?: boolean }) {
  return (
    <path
      d={SUIT_PATH[suit]}
      fill={RED.has(suit) ? INK.red : INK.black}
      transform={`translate(${x} ${y}) rotate(${flip ? 180 : 0}) scale(${size / 100}) translate(-50 -50)`}
    />
  );
}

// Classic pip positions on a 245×350 card (left/centre/right columns, rows top to bottom).
const L = 78, C = 122.5, R = 167;
const PIPS: Record<number, [number, number][]> = {
  2: [[C, 82], [C, 268]],
  3: [[C, 82], [C, 175], [C, 268]],
  4: [[L, 82], [R, 82], [L, 268], [R, 268]],
  5: [[L, 82], [R, 82], [C, 175], [L, 268], [R, 268]],
  6: [[L, 82], [R, 82], [L, 175], [R, 175], [L, 268], [R, 268]],
  7: [[L, 82], [R, 82], [C, 128], [L, 175], [R, 175], [L, 268], [R, 268]],
  8: [[L, 82], [R, 82], [C, 128], [L, 175], [R, 175], [C, 222], [L, 268], [R, 268]],
  9: [[L, 82], [R, 82], [L, 144], [R, 144], [C, 175], [L, 206], [R, 206], [L, 268], [R, 268]],
  10: [[L, 82], [R, 82], [C, 113], [L, 144], [R, 144], [L, 206], [R, 206], [C, 237], [L, 268], [R, 268]],
};

// Half of a court figure (head, headwear, robe); drawn twice, mirrored, like a real court card.
function CourtHalf({ rank, suit }: { rank: number; suit: PlainSuit }) {
  const red = RED.has(suit);
  const robe = red ? "#c4161c" : "#1d4f9c";
  const trim = red ? "#1d4f9c" : "#c4161c";
  const gold = "#e0a526";
  return (
    <g stroke="#1a1a1a" strokeWidth="2" strokeLinejoin="round">
      <path d="M62 175 L70 128 Q125 108 180 128 L188 175Z" fill={robe} />
      <path d="M100 175 L106 124 L144 124 L150 175Z" fill={gold} />
      <path d="M106 124 L125 150 L144 124" fill="none" stroke={trim} strokeWidth="4" />
      {[115, 125, 135].map((x) => (
        <circle key={x} cx={x} cy={162} r="3" fill={trim} stroke="none" />
      ))}
      <path d="M105 92 Q103 120 125 124 Q147 120 145 92 Q145 76 125 74 Q105 76 105 92Z" fill="#f6d2a9" />
      <path d="M115 96 h6 M129 96 h6" strokeWidth="2.5" />
      <path d="M118 110 Q125 114 132 110" fill="none" />
      {rank === 13 && <path d="M107 104 Q107 126 125 128 Q143 126 143 104 Q136 116 125 114 Q114 116 107 104Z" fill="#7a4a1c" />}
      {rank === 11 && <path d="M105 92 Q102 112 108 120 L108 96Z M145 92 Q148 112 142 120 L142 96Z" fill="#7a4a1c" />}
      {rank === 12 && <path d="M105 90 Q96 118 104 132 L110 98Z M145 90 Q154 118 146 132 L140 98Z" fill="#d9a441" />}
      {rank === 13 && <path d="M102 80 L100 50 L113 64 L125 44 L137 64 L150 50 L148 80Z" fill={gold} />}
      {rank === 12 && <path d="M106 78 Q125 52 144 78 Z M118 60 L125 48 L132 60" fill={gold} />}
      {rank === 11 && <path d="M100 82 Q104 58 125 56 Q150 58 152 80 Q150 70 125 70 Q104 72 100 82Z" fill={trim} />}
      {rank === 13 && <circle cx="125" cy="58" r="4" fill={robe} />}
      {rank === 13 && <path d="M168 128 L176 70" strokeWidth="4" stroke={gold} />}
      {rank === 11 && <path d="M82 170 L76 110" strokeWidth="4" stroke="#8a8a8a" />}
      <g stroke="none">
        <Pip suit={suit} x={rank === 12 ? 82 : 160} y={150} size={30} />
      </g>
    </g>
  );
}

function Court({ rank, suit }: { rank: number; suit: PlainSuit }) {
  const line = RED.has(suit) ? INK.red : INK.black;
  return (
    <g>
      <rect x="52" y="44" width="141" height="262" rx="4" fill="#fbf3dc" stroke={line} strokeWidth="2" />
      <svg x="52" y="44" width="141" height="262" viewBox="50 40 150 270" preserveAspectRatio="none">
        <CourtHalf rank={rank} suit={suit} />
        <g transform="rotate(180 125 175)">
          <CourtHalf rank={rank} suit={suit} />
        </g>
        <path d="M54 175 H196" stroke={line} strokeWidth="1.5" />
      </svg>
    </g>
  );
}

function Corner({ label, suit, color }: { label: string; suit: PlainSuit; color: string }) {
  return (
    <g>
      <text x="30" y="58" textAnchor="middle" fontFamily={SERIF} fontWeight="700" fontSize={label.length > 1 ? 46 : 54} fill={color} letterSpacing="-3">
        {label}
      </text>
      <Pip suit={suit} x={30} y={84} size={32} />
    </g>
  );
}

interface Props {
  id: CardId;
  tiplu?: CardId | null;
  selected?: boolean;
  dim?: boolean;
  size?: "hand" | "mini" | "pile";
  className?: string;
}

// A realistic playing card drawn as one SVG; Maal and jokers get a small gold tag for seen players.
export function PlayingCard({ id, tiplu, selected, dim, size = "hand", className = "" }: Props) {
  const h = size === "mini" ? "var(--mini-h)" : "var(--card-h)";
  const role = maalRole(id, tiplu ?? null);
  const man = isMan(id);
  const c = parseCard(id);
  const suit = c.suit as PlainSuit;
  const color = RED.has(c.suit) ? INK.red : INK.black;
  const style = role ? ROLE_STYLE[role] : man && tiplu ? ROLE_STYLE.man : null;
  return (
    <div
      className={`relative shrink-0 rounded-[7%/5%] bg-white transition-shadow ${dim ? "brightness-75" : ""} ${className}`}
      style={{
        height: h,
        width: `calc(${h} * 0.7)`,
        boxShadow: [
          selected ? "0 0 0 3px #fff, 0 0 18px 4px rgba(255,214,102,0.85)" : "",
          style ? `inset 0 0 0 2.5px ${style.ring}` : "",
          "0 1px 2px rgba(0,0,0,0.35), 0 4px 10px rgba(0,0,0,0.28)",
        ]
          .filter(Boolean)
          .join(", "),
      }}
    >
      <svg viewBox="0 0 245 350" className="absolute inset-0 h-full w-full" role="img" aria-label={man ? "Joker" : `${RANK_LABEL[c.rank]}${suit}`}>
        <rect x="1" y="1" width="243" height="348" rx="16" fill="#fdfcf8" stroke="#cfc8b8" strokeWidth="2" />
        {man ? (
          <JokerFace />
        ) : (
          <>
            <Corner label={RANK_LABEL[c.rank]} suit={suit} color={color} />
            <g transform="rotate(180 122.5 175)">
              <Corner label={RANK_LABEL[c.rank]} suit={suit} color={color} />
            </g>
            {c.rank === 1 ? (
              <Pip suit={suit} x={122.5} y={175} size={suit === "S" ? 118 : 88} />
            ) : c.rank > 10 ? (
              <Court rank={c.rank} suit={suit} />
            ) : (
              PIPS[c.rank].map(([x, y], i) => <Pip key={i} suit={suit} x={x} y={y} size={44} flip={y > 175} />)
            )}
          </>
        )}
      </svg>
      {style && (
        <>
          <div
            className="absolute right-[5%] top-[3%] grid aspect-square place-items-center rounded-full border border-white/80 font-display font-extrabold leading-none text-white shadow"
            style={{ height: `calc(${h} * 0.16)`, fontSize: `calc(${h} * 0.1)`, background: style.color }}
            title={style.name}
          >
            {style.tag}
          </div>
          {size !== "mini" && (
            <div
              className="absolute inset-x-[6%] bottom-[3%] rounded-sm text-center font-display font-extrabold uppercase leading-none text-white"
              style={{ fontSize: `calc(${h} * 0.075)`, padding: `calc(${h} * 0.012) 0`, background: style.color }}
            >
              {style.name}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Printed joker ("Man" card): an original jester design.
function JokerFace() {
  const letters = (fill: string) =>
    "JOKER".split("").map((ch, i) => (
      <text key={i} x="28" y={46 + i * 28} textAnchor="middle" fontFamily={SERIF} fontWeight="700" fontSize="26" fill={fill}>
        {ch}
      </text>
    ));
  return (
    <g>
      {letters(INK.red)}
      <g transform="rotate(180 122.5 175)">{letters(INK.black)}</g>
      <g stroke="#1a1a1a" strokeWidth="2.5" strokeLinejoin="round" transform="translate(6 0)">
        <path d="M80 150 Q70 90 44 82 Q80 70 110 120 Q118 60 125 52 Q132 60 140 120 Q170 70 206 82 Q180 90 170 150Z" fill="#c4161c" />
        <path d="M110 120 Q118 60 125 52 Q132 60 140 120 Q125 128 110 120Z" fill="#1d4f9c" />
        <circle cx="44" cy="82" r="9" fill="#e0a526" />
        <circle cx="125" cy="50" r="9" fill="#e0a526" />
        <circle cx="206" cy="82" r="9" fill="#e0a526" />
        <path d="M80 150 Q125 140 170 150 L166 162 Q125 152 84 162Z" fill="#e0a526" />
        <path d="M88 162 Q86 220 125 228 Q164 220 162 162Z" fill="#f6d2a9" />
        <path d="M104 186 q6 -6 12 0 M134 186 q6 -6 12 0" fill="none" strokeWidth="3" />
        <circle cx="104" cy="204" r="7" fill="#f4a3a3" stroke="none" />
        <circle cx="146" cy="204" r="7" fill="#f4a3a3" stroke="none" />
        <path d="M108 204 Q125 222 142 204" fill="#7f1d1d" />
        <path d="M84 232 L100 222 L112 238 L125 224 L138 238 L150 222 L166 232 L160 250 Q125 262 90 250Z" fill="#fbf3dc" />
        <path d="M90 250 Q125 262 160 250 L174 300 Q125 312 76 300Z" fill="#1d4f9c" />
        <path d="M125 256 V305" stroke="#e0a526" strokeWidth="5" />
      </g>
    </g>
  );
}

export function CardBack({ size = "pile", className = "" }: { size?: "hand" | "mini" | "pile"; className?: string }) {
  const h = size === "mini" ? "var(--mini-h)" : "var(--card-h)";
  return (
    <div
      className={`card-back shrink-0 rounded-[7%/5%] ${className}`}
      style={{ height: h, width: `calc(${h} * 0.7)` }}
    />
  );
}

const SUIT_CHAR: Record<string, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };

// Compact text chip of a meld, like "7♥ 8♥ 9♥".
export function MeldChip({ cards, tiplu, exposed }: { cards: CardId[]; tiplu?: CardId | null; exposed?: boolean }) {
  return (
    <div className={`flex items-center gap-0.5 rounded-md bg-white px-1 py-0.5 font-serif text-[11px] font-bold leading-none shadow ${exposed ? "ring-1 ring-marigold" : ""}`}>
      {cards.map((id) => {
        if (isMan(id)) return <span key={id}>🃏</span>;
        const c = parseCard(id);
        const role = maalRole(id, tiplu ?? null);
        return (
          <span key={id} className={`${RED.has(c.suit) ? "text-[#c4161c]" : "text-[#151515]"} ${role ? "underline decoration-amber-500 decoration-2" : ""}`}>
            {RANK_LABEL[c.rank]}
            {SUIT_CHAR[c.suit]}
          </span>
        );
      })}
    </div>
  );
}
