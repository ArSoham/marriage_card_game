import { describe, expect, it } from "vitest";
import { maalRole } from "../src/lib/game/cards";
import { classifyMeld, findDublees, findTriples, openingKind, partitionMelds, partitionTriples } from "../src/lib/game/melds";
import { countMaal, settle } from "../src/lib/game/scoring";
import { applyAction, joinRoom, newRoom, GameError } from "../src/lib/game/engine";
import { DEFAULT_SCORING, RoomState } from "../src/lib/game/types";
import { viewFor } from "../src/lib/game/view";

const ctx = { offline: new Set<string>() };

describe("melds", () => {
  it("validates pure sequences with ace low/high but not wrapping", () => {
    expect(classifyMeld(["H-1-0", "H-2-0", "H-3-1"], null)).toBe("pure");
    expect(classifyMeld(["H-12-0", "H-13-0", "H-1-1"], null)).toBe("pure");
    expect(classifyMeld(["H-13-0", "H-1-0", "H-2-1"], null)).toBeNull();
    expect(classifyMeld(["H-4-0", "S-5-0", "H-6-0"], null)).toBeNull();
  });
  it("tunnela, triplet and wild melds", () => {
    expect(classifyMeld(["S-9-0", "S-9-1", "S-9-2"], null)).toBe("tunnela");
    expect(classifyMeld(["S-9-0", "H-9-1", "C-9-2"], null)).toBe("triplet");
    expect(classifyMeld(["S-9-0", "S-9-1", "C-9-2"], null)).toBeNull();
    // Tiplu = D7: any 7 is a joker, D6/D8 are Jhiplu/Poplu.
    expect(classifyMeld(["H-4-0", "H-6-0", "C-7-0"], "D-7-0")).toBe("dirty");
    expect(classifyMeld(["H-4-0", "S-4-0", "D-8-0"], "D-7-0")).toBe("dirtyTriplet");
    expect(classifyMeld(["H-4-0", "H-6-0", "C-7-0"], null)).toBeNull();
  });
  it("maal roles wrap around ranks", () => {
    expect(maalRole("S-1-0", "S-13-0")).toBe("poplu");
    expect(maalRole("S-13-0", "S-1-0")).toBe("jhiplu");
    expect(maalRole("H-13-0", "S-13-0")).toBe("joker");
  });
  it("finds opening combinations in a hand", () => {
    const hand = ["H-1-0", "H-2-0", "H-3-0", "S-5-0", "S-5-1", "S-5-2", "C-10-0", "C-11-0", "C-12-0", "D-2-0"];
    expect(findTriples(hand, 3, openingKind)).toHaveLength(3);
    expect(partitionTriples(hand.slice(0, 9), openingKind)).toHaveLength(3);
  });
});

describe("scoring", () => {
  it("counts marriage and singles", () => {
    const m = countMaal(["D-6-0", "D-7-0", "D-8-0", "D-8-1"], "D-7-0", DEFAULT_SCORING);
    expect(m.marriages).toBe(1);
    expect(m.points).toBe(15 + 2);
  });
  it("settles zero-sum with winner bonus", () => {
    const out = settle(
      [
        { playerId: "a", seen: "sequences", rawMaal: 5, tunnelaPoints: 0 },
        { playerId: "b", seen: "sequences", rawMaal: 2, tunnelaPoints: 0 },
        { playerId: "c", seen: null, rawMaal: 4, tunnelaPoints: 0 },
      ],
      "a",
      "murder",
      DEFAULT_SCORING,
      false,
    );
    expect(out.reduce((s, x) => s + x.delta, 0)).toBe(0);
    // murder: c's maal ignored. totals 5,2,0 -> sum 7: a=15-7+3+10, b=6-7-3, c=0-7-10
    expect(out.map((x) => x.delta)).toEqual([21, -4, -17]);
  });
  it("kidnap moves unseen maal to winner", () => {
    const out = settle(
      [
        { playerId: "a", seen: "sequences", rawMaal: 0, tunnelaPoints: 0 },
        { playerId: "b", seen: null, rawMaal: 6, tunnelaPoints: 0 },
      ],
      "a",
      "kidnap",
      DEFAULT_SCORING,
      false,
    );
    expect(out[0].maal).toBe(6);
    expect(out[0].delta).toBe(12 - 6 + 10);
  });
});

function twoPlayerRoom(): RoomState {
  let s = newRoom("ABCDE", { playerId: "a", nickname: "A", avatar: "tiger", ready: true });
  s = joinRoom(s, { playerId: "b", nickname: "B", avatar: "yak", ready: false });
  return applyAction(s, "a", { type: "start" }, ctx);
}

describe("engine", () => {
  it("deals 21 cards and enforces turns", () => {
    const s = twoPlayerRoom();
    const g = s.game!;
    expect(g.players.every((p) => p.hand.length === 21)).toBe(true);
    expect(g.stock.length + g.discard.length).toBe(159 - 42);
    const cur = g.players[g.turn].playerId;
    const other = cur === "a" ? "b" : "a";
    expect(() => applyAction(s, other, { type: "drawStock" }, ctx)).toThrow(GameError);
    expect(() => applyAction(s, cur, { type: "discard", card: g.players[g.turn].hand[0] }, ctx)).toThrow(GameError);
    const s2 = applyAction(s, cur, { type: "drawDiscard" }, ctx);
    const picked = s2.game!.players[g.turn].pickedFromDiscard!;
    expect(() => applyAction(s2, cur, { type: "discard", card: picked }, ctx)).toThrow(/just picked/);
    const s3 = applyAction(s2, cur, { type: "discard", card: s2.game!.players[g.turn].hand[0] }, ctx);
    expect(s3.game!.turn).not.toBe(g.turn);
  });

  it("view hides opponents' cards and the tiplu", () => {
    const s = twoPlayerRoom();
    s.game!.tiplu = "S-5-0";
    const v = viewFor(s, 1, "a", new Set());
    const json = JSON.stringify(v);
    for (const c of s.game!.players[1].hand) expect(json.includes(`"${c}"`) && !s.game!.players[0].hand.includes(c) && c !== v.game?.discardTop).toBe(false);
    expect(v.game!.tiplu).toBeNull();
  });

  it("show, pick tiplu, and go out", () => {
    let s = twoPlayerRoom();
    const g = s.game!;
    g.turn = 0;
    // 21 cards: 7 pure sequences, discard filler drawn.
    g.players[0].hand = [
      "H-1-0", "H-2-0", "H-3-0",
      "S-4-0", "S-5-0", "S-6-0",
      "C-7-0", "C-8-0", "C-9-0",
      "D-10-0", "D-11-0", "D-12-0",
      "H-7-1", "H-8-1", "H-9-1",
      "S-11-1", "S-12-1", "S-13-1",
      "C-1-1", "C-2-1", "C-3-1",
    ];
    g.stock.push("D-5-2");
    s = applyAction(s, "a", { type: "drawStock" }, ctx);
    s = applyAction(s, "a", { type: "show", cards: ["H-1-0", "H-2-0", "H-3-0", "S-4-0", "S-5-0", "S-6-0", "C-7-0", "C-8-0", "C-9-0"] }, ctx);
    expect(s.game!.phase).toBe("pickTiplu");
    s = applyAction(s, "a", { type: "pickTiplu", index: 0 }, ctx);
    expect(s.game!.tiplu).toBeTruthy();
    s = applyAction(s, "a", { type: "finish", discard: "D-5-2" }, ctx);
    expect(s.status).toBe("roundEnd");
    expect(s.result!.winnerId).toBe("a");
    expect(s.result!.players.reduce((x, p) => x + p.delta, 0)).toBe(0);
  });

  it("blocks a seen player from taking a discarded wild card", () => {
    const s = twoPlayerRoom();
    const g = s.game!;
    g.turn = 0;
    g.tiplu = "S-5-0";
    g.players[0].seen = "sequences";
    g.discard.push("H-5-1");
    expect(() => applyAction(s, "a", { type: "drawDiscard" }, ctx)).toThrow(/wild/);
    g.players[0].seen = "dublees";
    g.players[0].hand.push("H-5-2");
    expect(applyAction(s, "a", { type: "drawDiscard" }, ctx).game!.phase).toBe("discard");
  });
});

describe("Nepali (Bhoos) rules", () => {
  it("alter, ordinary joker and man card roles", () => {
    expect(maalRole("H-3-0", "D-3-0")).toBe("alter");
    expect(maalRole("C-3-0", "D-3-0")).toBe("joker");
    expect(maalRole("M-0-1", "D-3-0")).toBe("man");
  });
  it("sequences of 3+ cards, with and without jokers", () => {
    expect(classifyMeld(["S-4-0", "S-5-0", "S-6-0", "S-7-0"], null)).toBe("pure");
    expect(classifyMeld(["S-10-0", "S-11-0", "S-12-0", "S-13-0", "S-1-0"], null)).toBe("pure");
    expect(classifyMeld(["S-4-0", "M-0-0", "S-6-0", "S-7-0"], "D-9-0")).toBe("dirty");
    expect(classifyMeld(["S-4-0", "M-0-0", "M-0-1"], "D-9-0")).toBeNull();
    expect(classifyMeld(["M-0-0", "M-0-1", "M-0-2"], null)).toBe("tunnela");
  });
  it("man cards never complete a dublee", () => {
    expect(findDublees(["M-0-0", "M-0-1"], 1)).toBeNull();
  });
  it("partitions a finishing hand with a 4-card run", () => {
    const cards = ["H-1-0", "H-2-0", "H-3-0", "H-4-0", "S-9-0", "S-9-1", "S-9-2", "C-5-0", "D-5-0", "M-0-0", "D-10-0", "D-11-0"];
    // 4 + 3 + 3 (trial with man) + needs 2 more... add a joker-filled run
    const all = [...cards, "D-12-0"];
    expect(partitionMelds(all, (1 << all.length) - 1, "C-13-0")).not.toBeNull();
  });
  it("scores tunnelas by type and alter/man cards", () => {
    const m = countMaal(["D-4-0", "D-4-1", "D-4-2", "H-3-0", "M-0-0"], "D-3-0", DEFAULT_SCORING, [
      { kind: "tunnela", cards: ["D-4-0", "D-4-1", "D-4-2"] },
    ]);
    expect(m.points).toBe(20 + 5 + 5); // poplu tunnela + alter + man
    const n = countMaal(["S-8-0", "S-8-1", "S-8-2"], "D-3-0", DEFAULT_SCORING, [{ kind: "tunnela", cards: ["S-8-0", "S-8-1", "S-8-2"] }]);
    expect(n.tunnelaPoints).toBe(5);
  });
  it("the Tiplu is never a man card", () => {
    let s = twoPlayerRoom();
    const g = s.game!;
    g.turn = 0;
    g.players[0].seen = "sequences";
    g.phase = "pickTiplu";
    g.stock.unshift("M-0-9");
    s = applyAction(s, "a", { type: "pickTiplu", index: 0 }, ctx);
    expect(s.game!.tiplu!.startsWith("M")).toBe(false);
  });
});

describe("chat", () => {
  const room = () => joinRoom(newRoom("CHATS", { playerId: "a", nickname: "A", avatar: "tiger", ready: true }), { playerId: "b", nickname: "B", avatar: "yak", ready: false });
  it("stores trimmed messages and rate-limits", () => {
    let s = applyAction(room(), "a", { type: "chat", text: "  namaste \u0007 " }, { offline: new Set(), now: 1000 });
    expect(s.chat?.[0]).toMatchObject({ id: 1, playerId: "a", text: "namaste" });
    expect(() => applyAction(s, "a", { type: "chat", text: "again" }, { offline: new Set(), now: 1500 })).toThrow(GameError);
    s = applyAction(s, "b", { type: "chat", text: "hi" }, { offline: new Set(), now: 1500 });
    expect(viewFor(s, 1, "a", new Set()).chat).toHaveLength(2);
  });
  it("rejects empty and outsider messages", () => {
    expect(() => applyAction(room(), "a", { type: "chat", text: "   " }, { offline: new Set() })).toThrow(GameError);
    expect(() => applyAction(room(), "zz", { type: "chat", text: "hey" }, { offline: new Set() })).toThrow(GameError);
  });
});
