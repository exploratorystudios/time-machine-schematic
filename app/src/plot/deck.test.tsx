import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { type DeckItem, deckStep, PlotDeck } from "./deck";

const items: DeckItem[] = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `Plot ${i}` }));
const deck = (count?: 1 | 2) =>
  render(
    <PlotDeck
      id="test"
      plots={items}
      count={count}
      render={(it) => <div data-testid="shown">{it.title}</div>}
    />,
  );
const shown = () => screen.queryAllByTestId("shown").map((e) => e.textContent);

describe("PlotDeck", () => {
  beforeEach(() => localStorage.clear());

  it("steps and wraps", () => {
    expect(deckStep(0, 1, 5)).toBe(1);
    expect(deckStep(4, 1, 5)).toBe(0);
    expect(deckStep(0, -1, 5)).toBe(4);
    expect(deckStep(3, 1, 0)).toBe(0);
  });

  it("mounts only the plot on screen and cycles with the buttons and [ ]", () => {
    deck();
    expect(shown()).toEqual(["Plot 0"]);
    expect(screen.getByText(/1 of 5/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Next plot (])"));
    expect(shown()).toEqual(["Plot 1"]);
    act(() => {
      fireEvent.keyDown(document.body, { key: "]" });
    });
    expect(shown()).toEqual(["Plot 2"]);
    act(() => {
      fireEvent.keyDown(document.body, { key: "[" });
      fireEvent.keyDown(document.body, { key: "[" });
      fireEvent.keyDown(document.body, { key: "[" });
    });
    expect(shown()).toEqual(["Plot 4"]);
    expect(screen.getByText(/5 of 5/)).toBeTruthy();
  });

  it("shows two side by side, and remembers the choice", () => {
    const { unmount } = deck();
    fireEvent.click(screen.getByTitle("Two side by side"));
    expect(shown()).toEqual(["Plot 0", "Plot 1"]);
    fireEvent.click(screen.getByLabelText("Previous plot ([)"));
    expect(shown()).toEqual(["Plot 4", "Plot 0"]);
    unmount();
    deck();
    expect(shown()).toEqual(["Plot 4", "Plot 0"]);
  });

  it("ignores [ ] while typing", () => {
    render(
      <>
        <input aria-label="elsewhere" />
        <PlotDeck id="t2" plots={items} render={(it) => <div data-testid="shown">{it.title}</div>} />
      </>,
    );
    fireEvent.keyDown(screen.getByLabelText("elsewhere"), { key: "]" });
    expect(shown()).toEqual(["Plot 0"]);
  });
});
