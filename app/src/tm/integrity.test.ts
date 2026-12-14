import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script
import { check } from "../../scripts/math-integrity.mjs";

describe("Austin's research files", () => {
  it("are byte-identical to the recorded manifest", () => {
    const { bad, total } = check();
    expect(total).toBeGreaterThan(80);
    expect(bad).toEqual([]);
  });
});
