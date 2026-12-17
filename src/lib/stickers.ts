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

export function isValidReaction(kind: string): boolean {
  if (kind.startsWith("chat:")) {
    const i = Number(kind.slice(5));
    return Number.isInteger(i) && i >= 0 && i < QUICK_CHATS.length;
  }
  return STICKERS.some((s) => s.id === kind);
}
