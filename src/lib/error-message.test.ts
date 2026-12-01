import { describe, expect, it } from "vitest";
import { playbackErrorDetail, playbackErrorMessage, playbackErrorReport } from "./error-message";

describe("playbackErrorMessage", () => {
  it("shows our name and the code for a Shaka error", () => {
    expect(playbackErrorMessage({ code: 1001, message: "Shaka Error 1001", category: 1 })).toBe("EYZFlow Player error 1001");
  });

  it("keeps our own messages for errors without a code", () => {
    expect(playbackErrorMessage(new Error("Stream not found"))).toBe("Stream not found");
  });

  it("never passes on a message that names Shaka", () => {
    expect(playbackErrorMessage(new Error("Shaka Error 6001"))).toBe("Playback failed.");
    expect(playbackErrorMessage({ message: "shaka.util.Error" })).toBe("Playback failed.");
  });

  it("falls back to a generic message", () => {
    expect(playbackErrorMessage(undefined)).toBe("Playback failed.");
    expect(playbackErrorMessage({ code: 0 })).toBe("Playback failed.");
    expect(playbackErrorMessage("boom")).toBe("Playback failed.");
  });
});

describe("playbackErrorDetail", () => {
  it("names the media element error of a 3016", () => {
    const err = { code: 3016, category: 3, data: [3, -12927, "Decoder error"] };
    expect(playbackErrorDetail(err)).toBe("media 3 MEDIA_ERR_DECODE, extended -12927, Decoder error");
    expect(playbackErrorReport(err)).toBe("EYZFlow Player error 3016 (media 3 MEDIA_ERR_DECODE, extended -12927, Decoder error)");
  });

  it("lists other errors' plain data and skips objects", () => {
    expect(playbackErrorDetail({ code: 1002, data: ["https://stream.example/a.m4s", { x: 1 }, 2] })).toBe("https://stream.example/a.m4s, 2");
  });

  it("is null without detail", () => {
    expect(playbackErrorDetail({ code: 3016, data: [] })).toBeNull();
    expect(playbackErrorReport({ code: 1001 })).toBe("EYZFlow Player error 1001");
  });
});
