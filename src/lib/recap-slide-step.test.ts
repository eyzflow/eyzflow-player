import { describe, expect, it } from "vitest";
import { slideStep, STACK_DEPTH, type SlideState } from "./recap-slide-step";

const start: SlideState = { index: 0, done: false, run: 0, dir: 1, trail: [] };

describe("slideStep", () => {
  it("puts the slide before on top of the stack behind, with the direction", () => {
    const next = slideStep(start, { type: "go", to: 1, count: 5 });
    expect(next).toEqual({ index: 1, done: false, run: 1, dir: 1, trail: [{ index: 0, run: 0 }] });
    const back = slideStep(next, { type: "go", to: 0, count: 5 });
    expect(back).toMatchObject({ index: 0, run: 2, dir: -1, trail: [{ index: 1, run: 1 }, { index: 0, run: 0 }] });
  });

  it("keeps only the latest slides in the stack", () => {
    let state = start;
    for (let i = 1; i <= 6; i++) state = slideStep(state, { type: "go", to: i, count: 10 });
    expect(state.trail).toHaveLength(STACK_DEPTH);
    expect(state.trail.map((s) => s.index)).toEqual([5, 4, 3]);
    expect(state.trail.map((s) => s.run)).toEqual([5, 4, 3]);
  });

  it("stays within the slides, and finishing keeps the slide and the stack", () => {
    expect(slideStep(start, { type: "go", to: 9, count: 3 }).index).toBe(2);
    expect(slideStep(start, { type: "go", to: -1, count: 3 }).index).toBe(0);
    const twice = slideStep(slideStep(start, { type: "go", to: 1, count: 3 }), { type: "finish" });
    expect(twice).toMatchObject({ index: 1, done: true, run: 1, trail: [{ index: 0, run: 0 }] });
  });
});
