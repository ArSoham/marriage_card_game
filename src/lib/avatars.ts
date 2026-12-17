export const AVATARS = [
  { id: "tiger", emoji: "🐯", bg: "#f59e0b" },
  { id: "yak", emoji: "🐃", bg: "#78716c" },
  { id: "monkey", emoji: "🐒", bg: "#a16207" },
  { id: "rhino", emoji: "🦏", bg: "#64748b" },
  { id: "panda", emoji: "🐼", bg: "#0f766e" },
  { id: "rooster", emoji: "🐓", bg: "#dc2626" },
  { id: "elephant", emoji: "🐘", bg: "#6366f1" },
  { id: "fox", emoji: "🦊", bg: "#ea580c" },
  { id: "owl", emoji: "🦉", bg: "#854d0e" },
  { id: "frog", emoji: "🐸", bg: "#16a34a" },
  { id: "dragon", emoji: "🐲", bg: "#be123c" },
  { id: "goat", emoji: "🐐", bg: "#0369a1" },
] as const;

export type AvatarId = (typeof AVATARS)[number]["id"];

export const avatarOf = (id: string) => AVATARS.find((a) => a.id === id) ?? AVATARS[0];

export const NICKNAME_IDEAS = ["Maal Chor", "Tiplu King", "Vandol Don", "Jhiplu Expert", "Last Card", "Bluff Master"];
