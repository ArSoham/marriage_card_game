import { avatarOf } from "@/lib/avatars";

export function Avatar({ id, size = 44, ring }: { id: string; size?: number | string; ring?: string }) {
  const a = avatarOf(id);
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full border-2 border-cream/80 shadow-md ${ring ?? ""}`}
      style={{ width: size, height: size, background: a.bg, fontSize: typeof size === "number" ? size * 0.55 : `calc(${size} * 0.55)` }}
    >
      <span className="leading-none">{a.emoji}</span>
    </div>
  );
}

export function Watermark() {
  return <div className="watermark fixed inset-0 z-0" />;
}
