import { describe, expect, it } from "vitest";
import { recapSegmentRequests, recapVariant, type StreamLike, type VariantLike } from "./recap-preload";

/** A stream of 4-second segments `<name>/<n>.m4s`, with an init segment. */
function stream(id: number, name: string, height?: number, lazy = false): StreamLike {
  const index = {
    find: (t: number) => (t >= 0 ? Math.floor(t / 4) : null),
    get: (p: number) => ({
      getUris: () => [`${name}/${p}.m4s`],
      getStartByte: () => 0,
      getEndByte: () => null,
      getStartTime: () => p * 4,
      getEndTime: () => p * 4 + 4,
      initSegmentReference: { getUris: () => [`${name}/init.mp4`], getStartByte: () => 0, getEndByte: () => null },
    }),
  };
  const s: StreamLike = { id, height, segmentIndex: lazy ? null : index };
  if (lazy) s.createSegmentIndex = async () => { s.segmentIndex = index; };
  return s;
}

const audio = stream(100, "a");
const audioFr = stream(101, "a-fr");
const variants: VariantLike[] = [
  { id: 1, bandwidth: 800_000, video: stream(1, "v360", 360), audio },
  { id: 2, bandwidth: 2_500_000, video: stream(2, "v720", 720, true), audio },
  { id: 3, bandwidth: 5_000_000, video: stream(3, "v1080", 1080), audio },
  { id: 4, bandwidth: 2_400_000, video: stream(4, "v720b", 720), audio: audioFr },
];

describe("recapVariant", () => {
  it("drops to the best picture up to 720p with the same audio", () => {
    expect(recapVariant(variants, 3, 720)?.id).toBe(2);
  });
  it("never needs more bandwidth than now", () => {
    expect(recapVariant(variants, 1, 720)?.id).toBe(1);
  });
  it("leaves out variants the key system or the app ruled out", () => {
    expect(recapVariant([{ ...variants[1], allowedByKeySystem: false }, variants[0], variants[2]], 3, 720)?.id).toBe(1);
  });
});

describe("recapSegmentRequests", () => {
  it("asks for the init and the segments covering the first seconds of the moment, video and audio", async () => {
    const requests = await recapSegmentRequests(variants, 3, 210, { seconds: 4 });
    expect(requests.map((r) => r.uri)).toEqual(["v720/init.mp4", "v720/52.m4s", "v720/53.m4s", "a/init.mp4", "a/52.m4s", "a/53.m4s"]);
  });
  it("also takes the segment before a moment at a segment's start, as Shaka's seek asks for it", async () => {
    const requests = await recapSegmentRequests(variants, 3, 208, { seconds: 2 });
    expect(requests.filter((r) => r.uri.startsWith("v720/")).map((r) => r.uri)).toEqual(["v720/init.mp4", "v720/51.m4s", "v720/52.m4s"]);
  });
  it("stops at the segment that covers the end", async () => {
    const requests = await recapSegmentRequests(variants, 3, 210, { seconds: 1 });
    expect(requests.filter((r) => r.uri.startsWith("v720/")).map((r) => r.uri)).toEqual(["v720/init.mp4", "v720/52.m4s"]);
  });
});
