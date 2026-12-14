import { describe, expect, it } from "vitest";
import { readRepoFile } from "./lab-node";
import { splitPage } from "./sections";

describe("splitPage (Austin's text, cut verbatim from his pages)", () => {
  it("finds every step of the explainer with its own HTML untouched", () => {
    const src = readRepoFile("index.html");
    const s = splitPage("index.html", src);
    expect(s.get("step-1")?.title).toBe("Start with the Core Magnet");
    const html = s.get("step-1")?.html ?? "";
    expect(html).toContain("/tm/assets/central-magnet.gif");
    // the paragraph text is his, byte for byte
    expect(src).toContain("Put the <b>Core Magnet</b> in the middle of the Time Chamber.");
    expect(html).toContain("Put the <b>Core Magnet</b> in the middle of the Time Chamber.");
  });
  it("splits the paper into h2 sections and numbered h3 subsections", () => {
    const s = splitPage("temporal-mechanics.html", readRepoFile("temporal-mechanics.html"));
    expect(s.get("s2")?.title).toBe("2 · Clocks and the temporal field");
    expect(s.get("s5.3")?.title).toMatch(/^5\.3 Monopole radiation/);
    expect(s.get("s3.rule6")?.title).toMatch(/^Rule 6/);
    expect(s.get("abstract")).toBeTruthy();
    expect(s.get("s2.1")?.html).toContain("(1)");
    expect(s.get("s2")?.html).not.toContain("(1)");
  });
});
