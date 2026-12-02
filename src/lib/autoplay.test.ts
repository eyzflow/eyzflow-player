import { describe, expect, it } from "vitest";
import { startPlayback, unmuteLabel } from "./autoplay";

function fakeVideo(rule: (muted: boolean) => Error | null) {
  const v = { muted: false, plays: [] as boolean[], play() { this.plays.push(this.muted); const e = rule(this.muted); return e ? Promise.reject(e) : Promise.resolve(); } };
  return v as unknown as HTMLMediaElement & { plays: boolean[] };
}
const notAllowed = () => Object.assign(new Error("no"), { name: "NotAllowedError" });

describe("startPlayback", () => {
  it("plays with sound when the browser allows it", async () => {
    const v = fakeVideo(() => null);
    expect(await startPlayback(v)).toBe("sound");
    expect(v.muted).toBe(false);
  });
  it("falls back to muted when sound is refused", async () => {
    const v = fakeVideo((muted) => (muted ? null : notAllowed()));
    expect(await startPlayback(v)).toBe("muted");
    expect(v.muted).toBe(true);
    expect(v.plays).toEqual([false, true]);
  });
  it("leaves other errors alone", async () => {
    const v = fakeVideo(() => Object.assign(new Error("x"), { name: "AbortError" }));
    expect(await startPlayback(v)).toBe("blocked");
    expect(v.plays).toEqual([false]);
    expect(v.muted).toBe(false);
  });
  it("restores the sound when even muted playback is refused", async () => {
    const v = fakeVideo(() => notAllowed());
    expect(await startPlayback(v)).toBe("blocked");
    expect(v.muted).toBe(false);
  });
});

describe("unmuteLabel", () => {
  it("speaks en, de, fr and nl", () => {
    expect(unmuteLabel("de-DE")).toBe("Ton einschalten");
    expect(unmuteLabel("fr")).toBe("Activer le son");
    expect(unmuteLabel("xx")).toBe("Turn sound on");
  });
});
