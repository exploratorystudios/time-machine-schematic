import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_HIDDEN_NAV, useSettings } from "@/stores/settings";
import { NAV, navActive, visibleNav } from "./app-shell";

const paths = (pathname: string, showHidden = false, hidden = useSettings.getState().hiddenNav) =>
  visibleNav(NAV, hidden, showHidden, pathname).map((n) => n.to);

describe("sidebar", () => {
  beforeEach(() => useSettings.setState({ hiddenNav: DEFAULT_HIDDEN_NAV }));

  it("leads with Overview, the Machine, its clock ledger, Investigations, the rules, then the Plot workspace", () => {
    expect(NAV.slice(0, 7).map((n) => n.to)).toEqual([
      "/",
      "/machine",
      "/machine/ledger",
      "/investigations",
      "/research",
      "/plot",
      "/history",
    ]);
    expect(NAV.map((n) => n.to)).not.toContain("/build");
  });

  it("marks the Machine and its ledger apart", () => {
    expect(navActive("/machine", "/machine/core-magnet")).toBe(true);
    expect(navActive("/machine", "/machine/ledger")).toBe(false);
    expect(navActive("/machine/ledger", "/machine/ledger")).toBe(true);
  });

  it("has one Papers entry and no Jobs, LaTeX or Agent entities entry", () => {
    const tos = NAV.map((n) => n.to);
    expect(tos.filter((t) => t === "/papers")).toHaveLength(1);
    for (const gone of ["/jobs", "/latex", "/agent"]) expect(tos).not.toContain(gone);
  });

  it("hides Notes, Components and Prototype until asked", () => {
    expect(DEFAULT_HIDDEN_NAV).toEqual(["/notes", "/ui", "/prototype"]);
    const shown = paths("/");
    for (const to of DEFAULT_HIDDEN_NAV) expect(shown).not.toContain(to);
    expect(shown).toContain("/plot");
  });

  it("lists every entry in the show-hidden state", () => {
    expect(paths("/", true)).toEqual(NAV.map((n) => n.to));
  });

  it("keeps a hidden page in the list while you are on it", () => {
    expect(paths("/notes")).toContain("/notes");
    expect(paths("/notes")).not.toContain("/prototype");
  });

  it("toggles an entry in and out of the hidden set", () => {
    const { toggleNavHidden } = useSettings.getState();
    toggleNavHidden("/gallery");
    expect(useSettings.getState().hiddenNav).toContain("/gallery");
    expect(paths("/")).not.toContain("/gallery");
    toggleNavHidden("/notes");
    expect(useSettings.getState().hiddenNav).not.toContain("/notes");
    expect(paths("/")).toContain("/notes");
    toggleNavHidden("/gallery");
    expect(useSettings.getState().hiddenNav).toEqual(["/ui", "/prototype"]);
  });

  it("marks Papers active on a LaTeX paper, and research only on its own pages", () => {
    expect(navActive("/papers", "/latex/abc")).toBe(true);
    expect(navActive("/papers", "/papers")).toBe(true);
    expect(navActive("/research", "/research/topic/x")).toBe(true);
    expect(navActive("/research", "/research/originals")).toBe(false);
    expect(navActive("/research/originals", "/research/originals")).toBe(true);
    expect(navActive("/", "/plot")).toBe(false);
  });
});
