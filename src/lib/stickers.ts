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
];

// Nepali slang shout-outs: shown big over your avatar in Devanagari with the roman spelling below.
export const SLANGS: { roman: string; deva: string; emoji: string }[] = [
  { roman: "Maal her, jatha!", deva: "माल हेर्, जाठा!", emoji: "💰" },
  { roman: "Kasto chikne!", deva: "कस्तो चिक्ने!", emoji: "😏" },
  { roman: "Budo boka", deva: "बुढो बोका", emoji: "🐐" },
  { roman: "Lattu paryo", deva: "लट्टु पर्यो", emoji: "😍" },
  { roman: "Jholey aashiq", deva: "झोले आशिक", emoji: "💘" },
  { roman: "Keti-pattaune", deva: "केटी पट्टाउने", emoji: "😎" },
  { roman: "Geda jasto", deva: "गेडा जस्तो", emoji: "🥜" },
  { roman: "Laaj pachako", deva: "लाज पचाको", emoji: "🙈" },
  { roman: "Kasto dhakkan!", deva: "कस्तो ढक्कन!", emoji: "🤡" },
  { roman: "Balla buddhi aayo", deva: "बल्ल बुद्धि आयो", emoji: "💡" },
  { roman: "Tero setting chha?", deva: "तेरो सेटिङ छ?", emoji: "📱" },
  { roman: "Kasto hawa manche!", deva: "कस्तो हावा मान्छे!", emoji: "🌪️" },
  { roman: "Budi ko gulam", deva: "बुढीको गुलाम", emoji: "👰" },
  { roman: "Jhyammai paryo", deva: "झ्याम्मै पर्यो", emoji: "😵" },
  { roman: "Muji romance", deva: "मुजी रोमान्स", emoji: "🌹" },
  { roman: "Kasto latthak!", deva: "कस्तो लठ्ठक!", emoji: "🥴" },
  { roman: "Bheja fry", deva: "भेजा फ्राइ", emoji: "🍳" },
  { roman: "Kasto hawa taal!", deva: "कस्तो हावा ताल!", emoji: "🎭" },
  { roman: "Chup laag, boka!", deva: "चुप लाग्, बोका!", emoji: "🤫" },
  { roman: "Bihe garera her!", deva: "बिहे गरेर हेर्!", emoji: "💍" },
];

// Big emojis that burst out of your avatar.
export const EMOJIS = ["😂", "🤣", "🔥", "💀", "😭", "😡", "🤡", "🥳", "😎", "🙏", "🤌", "🫣", "🤯", "😈", "💸", "🎉"];

// Older clients sent quick chats by index; kept so their messages still show.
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

const indexIn = (kind: string, prefix: string, list: readonly unknown[]) => {
  const i = Number(kind.slice(prefix.length));
  return kind.startsWith(prefix) && Number.isInteger(i) && i >= 0 && i < list.length ? i : -1;
};
export const slangOf = (kind: string) => SLANGS[indexIn(kind, "slang:", SLANGS)];
export const emojiOf = (kind: string) => EMOJIS[indexIn(kind, "emoji:", EMOJIS)];

export function isValidReaction(kind: string): boolean {
  if (kind.startsWith("throw:")) return !!throwableOf(kind);
  if (kind.startsWith("slang:")) return !!slangOf(kind);
  if (kind.startsWith("emoji:")) return !!emojiOf(kind);
  if (kind.startsWith("chat:")) return indexIn(kind, "chat:", QUICK_CHATS) >= 0;
  return STICKERS.some((s) => s.id === kind);
}
