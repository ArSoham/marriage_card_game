import { describe, expect, it } from "vitest";
import { arrangeDublees, arrangeHand, arrangeRuns, maalCounts, syncGroups } from "../src/lib/game/groups";

const hand = ["H-2-0", "H-3-0", "H-4-0", "H-5-0", "S-9-0", "S-9-1", "S-9-2", "C-5-0", "D-5-0", "D-11-0", "D-11-1", "C-1-0"];
const same = (groups: string[][]) => groups.flat().sort();

describe("arrange buttons", () => {
  it("Run puts tunnelas and pure 3-card runs first", () => {
    const g = arrangeRuns(hand);
    expect(same(g)).toEqual([...hand].sort());
    expect(g[0]).toEqual(["S-9-0", "S-9-1", "S-9-2"]);
    expect(g[1]).toEqual(["H-2-0", "H-3-0", "H-4-0"]);
    expect(g).toHaveLength(3);
  });
  it("Dub puts identical pairs first", () => {
    const g = arrangeDublees(hand);
    expect(same(g)).toEqual([...hand].sort());
    expect(g.slice(0, 2)).toEqual([["S-9-0", "S-9-1"], ["D-11-0", "D-11-1"]]);
  });
  it("Arrange groups by suit before seeing and uses jokers after", () => {
    expect(arrangeHand(hand, null)).toHaveLength(4);
    const seen = arrangeHand(["H-2-0", "H-4-0", "C-7-1", "S-1-0"], "D-7-0");
    expect(seen[0].sort()).toEqual(["C-7-1", "H-2-0", "H-4-0"]);
  });
});

describe("maalCounts", () => {
  it("counts tiplu, poplu, jhiplu and ordinary jokers", () => {
    expect(maalCounts(["D-7-0", "D-7-1", "D-8-0", "D-6-0", "H-7-0", "S-7-0", "C-2-0"], "D-7-2")).toEqual({ tiplu: 2, poplu: 1, jhiplu: 1, joker: 2 });
  });
  it("wraps ranks: Ace is above King, 2 above Ace", () => {
    expect(maalCounts(["S-1-0", "S-12-0"], "S-13-0")).toEqual({ tiplu: 0, poplu: 1, jhiplu: 1, joker: 0 });
    expect(maalCounts(["S-2-0", "S-13-0"], "S-1-0")).toEqual({ tiplu: 0, poplu: 1, jhiplu: 1, joker: 0 });
  });
});

describe("syncGroups", () => {
  it("drops gone cards and adds new ones on the right", () => {
    const g = syncGroups([["H-2-0", "H-3-0", "H-4-0"], ["S-1-0", "C-9-0"]], ["H-2-0", "H-3-0", "H-4-0", "C-9-0", "D-5-0"], null);
    expect(g).toEqual([["H-2-0", "H-3-0", "H-4-0"], ["C-9-0", "D-5-0"]]);
  });
});
