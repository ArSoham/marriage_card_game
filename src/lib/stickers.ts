export type Face = "laugh" | "cry" | "shock" | "angry" | "party" | "facepalm" | "dance" | "uncle" | "sus" | "cool";

export const STICKERS: { id: string; text: string; face: Face }[] = [
  { id: "maal", text: "Maal Paryo!", face: "party" },
  { id: "khatam", text: "Khatam!", face: "cool" },
  { id: "hait", text: "Hait!", face: "angry" },
  { id: "gayo", text: "Aba Ta Gayo!", face: "cry" },
  { id: "luck", text: "Kasto Luck!", face: "shock" },
  { id: "jhiplu", text: "Jhiplu!", face: "laugh" },
  { id: "chor", text: "Tiplu Chor!", face: "sus" },
  { id: "laaj", text: "Laaj Pacha!", face: "facepalm" },
  { id: "bachiyo", text: "Bachiyo!", face: "uncle" },
  { id: "aayo", text: "Aayo Aayo!", face: "dance" },
  { id: "sakiyo", text: "Khel Sakiyo!", face: "party" },
  { id: "khelchhas", text: "Kasto Khelchhas!", face: "uncle" },
];

export const QUICK_CHATS = ["Ramro khel!", "Chito gara!", "Mero palo ho!", "Kasto maal!", "GG!", "Aaja ta jitne ho!"];

// Things you can throw at another player's avatar.
export const THROWABLES: { id: string; emoji: string; name: string }[] = [
  { id: "tomato", emoji: "🍅", name: "Tomato" },
  { id: "egg", emoji: "🥚", name: "Egg" },
  { id: "chappal", emoji: "🩴", name: "Chappal" },
  { id: "bomb", emoji: "💣", name: "Bomb" },
  { id: "water", emoji: "💦", name: "Paani" },
  { id: "rose", emoji: "🌹", name: "Rose" },
  { id: "kiss", emoji: "💋", name: "Kiss" },
  { id: "beer", emoji: "🍺", name: "Cheers" },
  { id: "momo", emoji: "🥟", name: "Momo" },
  { id: "chili", emoji: "🌶️", name: "Khursani" },
  { id: "clap", emoji: "👏", name: "Clap" },
  { id: "poop", emoji: "💩", name: "Poop" },
];

export const throwableOf = (kind: string) => (kind.startsWith("throw:") ? THROWABLES.find((t) => t.id === kind.slice(6)) : undefined);

export function isValidReaction(kind: string): boolean {
  if (kind.startsWith("throw:")) return !!throwableOf(kind);
  if (kind.startsWith("chat:")) {
    const i = Number(kind.slice(5));
    return Number.isInteger(i) && i >= 0 && i < QUICK_CHATS.length;
  }
  return STICKERS.some((s) => s.id === kind);
}
