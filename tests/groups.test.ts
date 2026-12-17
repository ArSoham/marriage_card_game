import { describe, expect, it } from "vitest";
import { autoArrange, describeGroup, maalCounts, syncGroups } from "../src/lib/game/groups";

describe("describeGroup", () => {
  it("names valid combinations", () => {
    expect(describeGroup(["H-2-0", "H-3-0", "H-4-0"], null)?.label).toBe("Pure sequence");
    expect(describeGroup(["H-12-0", "H-13-0", "H-1-0"], null)?.label).toBe("Pure sequence");
    expect(describeGroup(["S-9-0", "S-9-1", "S-9-2"], null)?.label).toBe("Tunnela");
    expect(describeGroup(["S-9-0", "H-9-0", "C-9-0"], null)?.label).toBe("Trial");
    expect(describeGroup(["S-9-0", "S-9-1"], null)?.label).toBe("Dublee");
  });
  it("explains invalid groups", () => {
    expect(describeGroup(["H-13-0", "H-1-0", "H-2-0"], null)?.reason).toMatch(/middle/);
    expect(describeGroup(["S-9-0", "S-9-1", "H-9-0"], null)?.reason).toMatch(/different suits/);
    expect(describeGroup(["S-2-0", "H-3-0", "C-4-0"], null)?.reason).toMatch(/share a suit/);
    expect(describeGroup(["H-2-0", "H-3-0", "M-0-0"], null)?.reason).toMatch(/after you see/);
  });
  it("jokers count only with a known Tiplu", () => {
    expect(describeGroup(["H-2-0", "H-4-0", "C-7-1"], "D-7-0")?.label).toBe("Sequence + joker");
    expect(describeGroup(["H-2-0", "H-4-0", "C-7-1"], null)?.tone).toBe("bad");
  });
  it("flags near combinations", () => {
    expect(describeGroup(["H-5-0", "H-6-0"], null)?.tone).toBe("near");
  });
});

describe("maalCounts", () => {
  it("counts each kind", () => {
    const c = maalCounts(["D-7-0", "D-7-1", "D-8-0", "D-6-0", "H-7-0", "S-7-0", "M-0-0", "C-2-0"], "D-7-2");
    expect(c).toEqual({ tiplu: 2, poplu: 1, jhiplu: 1, alter: 1, joker: 1, man: 1 });
  });
});

describe("autoArrange", () => {
  it("keeps every card exactly once and finds runs", () => {
    const hand = ["H-2-0", "H-3-0", "H-4-0", "S-9-0", "S-9-1", "S-9-2", "C-5-0", "D-5-0", "S-5-0", "D-11-0", "D-11-1", "C-1-0"];
    const groups = autoArrange(hand, null);
    expect(groups.flat().sort()).toEqual([...hand].sort());
    const labels = groups.map((g) => describeGroup(g, null)?.label);
    expect(labels).toContain("Tunnela");
    expect(labels).toContain("Pure sequence");
    expect(labels).toContain("Trial");
    expect(labels).toContain("Dublee");
  });
});

describe("syncGroups", () => {
  it("drops gone cards and adds new ones", () => {
    const g = syncGroups([["H-2-0", "H-3-0", "H-4-0"], ["S-1-0", "C-9-0"]], ["H-2-0", "H-3-0", "H-4-0", "C-9-0", "D-5-0"], null);
    expect(g).toEqual([["H-2-0", "H-3-0", "H-4-0"], ["C-9-0", "D-5-0"]]);
  });
});
