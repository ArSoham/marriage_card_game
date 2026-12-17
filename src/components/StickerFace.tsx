import type { Face } from "@/lib/stickers";

// Original hand-drawn style SVG faces for the Vandol sticker pack.
export function StickerFace({ face, size = 56 }: { face: Face; size?: number }) {
  const skin = face === "angry" ? "#f87171" : face === "sus" ? "#a3e635" : "#fcd34d";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {face === "dance" && (
        <g stroke="#7c2d12" strokeWidth="4" strokeLinecap="round">
          <path d="M10 30 L2 14" />
          <path d="M54 30 L62 20" />
        </g>
      )}
      {face === "party" && (
        <g>
          <path d="M20 12 L32 -2 L40 14 Z" fill="#c8282d" />
          <circle cx="8" cy="10" r="2.5" fill="#f3b229" />
          <circle cx="58" cy="14" r="2.5" fill="#22c55e" />
          <circle cx="54" cy="4" r="2" fill="#3b82f6" />
        </g>
      )}
      <circle cx="32" cy="34" r="24" fill={skin} stroke="#7c2d12" strokeWidth="2.5" />
      {face === "uncle" && (
        <g>
          {/* Dhaka topi */}
          <path d="M14 22 Q32 2 50 22 Z" fill="#b91c1c" stroke="#7c2d12" strokeWidth="2" />
          <path d="M20 16 L26 20 M30 12 L34 18 M40 14 L44 19" stroke="#fde68a" strokeWidth="2" />
          <path d="M20 44 Q26 38 32 43 Q38 38 44 44 Q38 46 32 45 Q26 46 20 44Z" fill="#3f2a14" />
        </g>
      )}
      {/* eyes */}
      {face === "laugh" || face === "dance" || face === "party" ? (
        <g stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M20 30 Q24 25 28 30" />
          <path d="M36 30 Q40 25 44 30" />
        </g>
      ) : face === "cry" ? (
        <g>
          <path d="M20 29 Q24 32 28 29" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M36 29 Q40 32 44 29" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M22 33 Q20 44 24 46 Q28 44 26 33Z" fill="#60a5fa" />
          <path d="M38 33 Q36 44 40 46 Q44 44 42 33Z" fill="#60a5fa" />
        </g>
      ) : face === "angry" ? (
        <g stroke="#3f2a14" strokeWidth="3" strokeLinecap="round">
          <path d="M18 24 L28 28" />
          <path d="M46 24 L36 28" />
          <circle cx="24" cy="32" r="2.5" fill="#3f2a14" />
          <circle cx="40" cy="32" r="2.5" fill="#3f2a14" />
        </g>
      ) : face === "sus" ? (
        <g>
          <path d="M18 30 H29" stroke="#3f2a14" strokeWidth="3" strokeLinecap="round" />
          <path d="M35 30 H46" stroke="#3f2a14" strokeWidth="3" strokeLinecap="round" />
          <circle cx="26" cy="32" r="2" fill="#3f2a14" />
          <circle cx="43" cy="32" r="2" fill="#3f2a14" />
        </g>
      ) : face === "cool" ? (
        <g>
          <rect x="15" y="26" width="15" height="9" rx="3" fill="#111827" />
          <rect x="34" y="26" width="15" height="9" rx="3" fill="#111827" />
          <path d="M30 29 H34" stroke="#111827" strokeWidth="2" />
        </g>
      ) : face === "facepalm" ? (
        <g>
          <path d="M20 30 Q24 32 28 30 M36 30 Q40 32 44 30" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M14 14 Q30 8 40 22 L42 34 Q34 36 30 30 Q22 30 14 26Z" fill="#f59e0b" stroke="#7c2d12" strokeWidth="2" />
        </g>
      ) : (
        <g fill="#3f2a14">
          <circle cx="24" cy="30" r={face === "shock" ? 4 : 3} fill="#fff" stroke="#3f2a14" strokeWidth="2" />
          <circle cx="40" cy="30" r={face === "shock" ? 4 : 3} fill="#fff" stroke="#3f2a14" strokeWidth="2" />
          <circle cx="24" cy="30" r="1.5" />
          <circle cx="40" cy="30" r="1.5" />
        </g>
      )}
      {/* mouth */}
      {face === "laugh" || face === "party" || face === "dance" ? (
        <path d="M20 40 Q32 54 44 40 Z" fill="#7f1d1d" stroke="#3f2a14" strokeWidth="2" />
      ) : face === "cry" ? (
        <path d="M24 50 Q32 42 40 50" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : face === "shock" ? (
        <ellipse cx="32" cy="46" rx="5" ry="7" fill="#7f1d1d" />
      ) : face === "angry" ? (
        <path d="M22 48 Q32 40 42 48" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : face === "sus" ? (
        <path d="M26 46 H40" stroke="#3f2a14" strokeWidth="3" strokeLinecap="round" />
      ) : face === "cool" ? (
        <path d="M22 44 Q34 52 44 42" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : face === "facepalm" ? (
        <path d="M24 48 Q32 44 40 48" stroke="#3f2a14" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M24 50 Q32 54 40 50" stroke="#3f2a14" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      )}
      {face === "angry" && <path d="M50 12 l4 -4 M54 14 l5 -1 M48 8 l1 -5" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />}
    </svg>
  );
}
