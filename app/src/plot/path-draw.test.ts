import { describe, expect, it } from "vitest";
import { findShortcut } from "@/lib/shortcuts";
import { formatPath, usePathDraw } from "./path-draw";

describe("drawing a line-integral path", () => {
  it("collects clicks for one plot and counts finished paths", () => {
    const d = usePathDraw.getState();
    d.start("p");
    usePathDraw.getState().add([1, 2]);
    usePathDraw.getState().add([Math.PI, -4]);
    expect(formatPath(usePathDraw.getState().pts)).toBe("1,2; 3.1416,-4");
    const before = usePathDraw.getState().done;
    usePathDraw.getState().finish();
    expect(usePathDraw.getState()).toMatchObject({ id: null, done: before + 1 });
    usePathDraw.getState().start("p");
    usePathDraw.getState().cancel();
    expect(usePathDraw.getState().pts).toEqual([]);
  });
});

describe("panel shortcuts", () => {
  const key = (code: string, o: Partial<KeyboardEvent>) =>
    ({ code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o }) as KeyboardEvent;
  it("toggle the library and the inspector on both platforms", () => {
    expect(findShortcut(key("KeyL", { altKey: true, metaKey: true }), true)?.id).toBe("toggle-library");
    expect(findShortcut(key("KeyL", { altKey: true, ctrlKey: true }), false)?.id).toBe("toggle-library");
    expect(findShortcut(key("KeyI", { altKey: true, metaKey: true }), true)?.id).toBe("toggle-inspector");
  });
});
