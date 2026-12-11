import { describe, expect, it } from "vitest";
import { parseTabRef, TabRefError } from "./tab-ref.js";

describe("parseTabRef", () => {
  it("accepts a numeric id", () => {
    expect(parseTabRef(142)).toEqual({ kind: "id", tabId: 142 });
  });

  it("accepts bare, prefixed and Pi-style ids", () => {
    expect(parseTabRef("142")).toEqual({ kind: "id", tabId: 142 });
    expect(parseTabRef("tab:142")).toEqual({ kind: "id", tabId: 142 });
    expect(parseTabRef("#142")).toEqual({ kind: "id", tabId: 142 });
    expect(parseTabRef("$tab:142(example.com)")).toEqual({ kind: "id", tabId: 142 });
  });

  it("accepts the active aliases", () => {
    for (const alias of ["active", "ACTIVE", "current", "active-tab", "当前"]) {
      expect(parseTabRef(alias)).toEqual({ kind: "active" });
    }
    expect(parseTabRef("$tab:active")).toEqual({ kind: "active" });
  });

  it("rejects anything it cannot resolve", () => {
    expect(() => parseTabRef("")).toThrow(TabRefError);
    expect(() => parseTabRef("dashboard")).toThrow(/Unrecognized tab reference/);
    expect(() => parseTabRef(-1)).toThrow(/positive integer/);
    expect(() => parseTabRef(1.5)).toThrow(/positive integer/);
  });

  it("does not treat a Pi mention embedded in prose as the reference", () => {
    expect(() => parseTabRef("check $tab:142(example.com) please")).toThrow(TabRefError);
  });
});
