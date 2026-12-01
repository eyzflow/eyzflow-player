import { describe, expect, it } from "vitest";
import { controlsScale } from "./controls-scale";

describe("controlsScale", () => {
  it("keeps 1–2", () => {
    expect(controlsScale(1)).toBe(1);
    expect(controlsScale(1.5)).toBe(1.5);
    expect(controlsScale(2)).toBe(2);
  });
  it("clamps out-of-range values", () => {
    expect(controlsScale(0.5)).toBe(1);
    expect(controlsScale(3)).toBe(2);
  });
  it("reads numeric strings and falls back to 1 otherwise", () => {
    expect(controlsScale("1.25")).toBe(1.25);
    expect(controlsScale(undefined)).toBe(1);
    expect(controlsScale(null)).toBe(1);
    expect(controlsScale("large")).toBe(1);
    expect(controlsScale(Number.NaN)).toBe(1);
    expect(controlsScale("")).toBe(1);
  });
});
