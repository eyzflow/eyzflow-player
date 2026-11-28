/** A slide shown earlier, still in the stack behind the current one: which slide, and the step it was shown at. */
export type StackedSlide = { index: number; run: number };

/** How many earlier slides the stack keeps: two fanned out behind the front one, and one fading away. */
export const STACK_DEPTH = 3;

/**
 * `run` goes up by one on every step, so each showing of a slide has its own key. `trail` holds the slides shown before,
 * the latest first, so they can stay in the stack behind the new one. `dir`: 1 forward, -1 back.
 */
export type SlideState = { index: number; done: boolean; run: number; dir: 1 | -1; trail: StackedSlide[] };
export type SlideAction = { type: "go"; to: number; count: number } | { type: "finish" };

export function slideStep(state: SlideState, action: SlideAction): SlideState {
  if (action.type === "finish") return { ...state, done: true };
  const index = Math.max(0, Math.min(action.count - 1, action.to));
  return {
    index,
    done: false,
    run: state.run + 1,
    dir: index < state.index ? -1 : 1,
    trail: [{ index: state.index, run: state.run }, ...state.trail].slice(0, STACK_DEPTH),
  };
}
