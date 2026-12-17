import { describe, expect, it } from "vitest";
import { cardsToWin } from "../src/lib/game/hint";

describe("cardsToWin", () => {
  const tiplu = "D-7-0";
  it("is null before seeing", () => {
    expect(cardsToWin(["H-1-0"], null, null)).toBeNull();
  });
  it("zero when the hand already forms melds", () => {
    const hand = ["H-2-0", "H-3-0", "H-4-0", "S-9-0", "H-9-0", "C-9-0", "C-11-0", "C-12-0", "C-13-0", "S-5-0", "S-6-0", "S-7-0"];
    expect(cardsToWin(hand, tiplu, "sequences")).toBe(0);
  });
  it("counts missing cards", () => {
    // Three full melds, one pair needing a card, plus one stray card to throw away.
    const hand = ["H-2-0", "H-3-0", "H-4-0", "S-9-0", "H-9-0", "C-9-0", "C-11-0", "C-12-0", "C-13-0", "S-5-0", "S-6-0", "H-12-0"];
    expect(cardsToWin(hand, tiplu, "sequences")).toBe(1);
    // With a 13th card in hand (after drawing) the stray card is the discard.
    expect(cardsToWin([...hand, "S-7-0"], tiplu, "sequences", 12)).toBe(0);
  });
  it("jokers fill gaps", () => {
    const hand = ["H-2-0", "H-4-0", "C-7-1", "S-9-0", "H-9-0", "C-9-0", "C-11-0", "C-12-0", "C-13-0", "S-5-0", "S-6-0", "S-7-0"];
    expect(cardsToWin(hand, tiplu, "sequences")).toBe(0);
  });
  it("dublee players need one more pair", () => {
    expect(cardsToWin(["H-2-0", "H-2-1", "S-3-0"], tiplu, "dublees")).toBe(0);
    expect(cardsToWin(["H-2-0", "S-3-0"], tiplu, "dublees")).toBe(1);
  });
});
