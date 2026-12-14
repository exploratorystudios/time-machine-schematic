import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Param } from "./contract";
import { OptionPicker } from "./option-picker";
import { isLayerParam, optionLabel, optionSummary, paramLabel, paramOptions } from "./options";
import { buildLibrary, searchLibrary } from "./workspace/library";

const layer: Param = {
  id: "layer",
  label: "field layer (0 temporal field, 1 gravity, 2 magnetic energy, 3 interference, 4 ring stacks)",
  min: 0,
  max: 4,
  step: 1,
  value: 0,
};
const mode: Param = {
  id: "mode",
  label: "drive",
  min: 0,
  max: 2,
  step: 1,
  value: 1,
  options: [
    { value: 0, label: "Off" },
    { value: 1, label: "Slow ramp" },
    { value: 2, label: "Magnetic interference" },
  ],
};

describe("choice params", () => {
  it("reads numbered choices out of a label, and prefers real options", () => {
    expect(paramOptions(layer)?.map((o) => o.label)).toEqual([
      "temporal field",
      "gravity",
      "magnetic energy",
      "interference",
      "ring stacks",
    ]);
    expect(paramLabel(layer)).toBe("field layer");
    expect(paramOptions(mode)).toBe(mode.options);
    expect(paramOptions({ ...layer, max: 6 })).toBeUndefined();
    expect(paramOptions({ id: "r", label: "radius (m)", min: 0, max: 5, value: 1 })).toBeUndefined();
  });

  it("names the current choice for the plot's subtitle", () => {
    expect(optionLabel(layer, 3)).toBe("interference");
    expect(optionSummary([layer, mode], { layer: 3 })).toBe("interference · Slow ramp");
    expect(isLayerParam(layer)).toBe(true);
    expect(isLayerParam(mode)).toBe(false);
  });

  it("shows up to 4 choices as a segmented control you can arrow through", () => {
    const onChange = vi.fn();
    render(<OptionPicker p={mode} value={1} onChange={onChange} />);
    const group = screen.getByRole("radiogroup", { name: "drive" });
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Slow ramp" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(2);
    fireEvent.click(screen.getByRole("radio", { name: "Off" }));
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("shows more than 4 as a dropdown that still carries the number", () => {
    const onChange = vi.fn();
    render(<OptionPicker p={layer} value={0} onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "field layer" });
    fireEvent.change(select, { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it("lets library search find a plot by one of its choices", () => {
    const def = {
      id: "levels",
      title: "Clock-rate well of each level",
      topics: [],
      group: "chambers",
      axes: { x: { label: "x" }, y: { label: "y" } },
      params: [layer, mode],
      source: { file: "lab/model.js" },
      series: () => [],
    };
    const lib = buildLibrary({ defs: [def], topics: [], groups: [] } as never);
    expect(searchLibrary(lib, { q: "interference" }).map((e) => e.key)).toEqual(["levels"]);
    expect(searchLibrary(lib, { q: "ring stacks" })).toHaveLength(1);
  });
});
