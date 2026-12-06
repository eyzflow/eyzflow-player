import { describe, expect, it } from "vitest";
import { readSubtitleSize, saveSubtitleSize, subtitleScale, subtitleSizeLabel } from "./subtitle-size";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("subtitle size", () => {
  it("is Medium until the viewer picks one", () => {
    expect(readSubtitleSize(memoryStorage())).toBe("medium");
    expect(readSubtitleSize(null)).toBe("medium");
  });

  it("remembers the pick", () => {
    const storage = memoryStorage();
    saveSubtitleSize("x-large", storage);
    expect(readSubtitleSize(storage)).toBe("x-large");
  });

  it("ignores values it doesn't know", () => {
    const storage = memoryStorage();
    storage.setItem("eyzflow-player:subtitle-size", "huge");
    expect(readSubtitleSize(storage)).toBe("medium");
  });

  it("survives storage that throws", () => {
    const refusing = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("denied"); },
    };
    expect(readSubtitleSize(refusing)).toBe("medium");
    expect(() => saveSubtitleSize("large", refusing)).not.toThrow();
  });

  it("scales from Medium", () => {
    expect(subtitleScale("medium")).toBe(1);
    expect(subtitleScale("small")).toBeLessThan(1);
    expect(subtitleScale("x-large")).toBeGreaterThan(subtitleScale("large"));
    expect(subtitleSizeLabel("x-large")).toBe("Extra large");
  });
});
