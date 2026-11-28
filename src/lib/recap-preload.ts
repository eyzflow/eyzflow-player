/**
 * Preloading a recap moment (recap with video): Shaka buffers only around the playhead, so the next slide's moment is
 * warmed in the browser's HTTP cache instead. The segments that will play there are fetched ahead with the same URL
 * and byte range Shaka will ask for, and its seek is then answered from the cache. Segments carry no request headers
 * (only licence requests do), so a plain fetch asks for exactly what Shaka will.
 */

/** The recap's video is about two thirds of the player wide: 720p is plenty, and makes every seek lighter. */
export const RECAP_VIDEO_MAX_HEIGHT = 720;
/** Seconds of a moment preloaded from its start: enough for the video to appear, the rest streams while it plays. */
export const RECAP_PRELOAD_SECONDS = 4;
/**
 * Shaka looks a seek's segment up this much earlier (`streaming.inaccurateManifestTolerance`, default 2 s), so a moment
 * near the start of a segment also asks for the one before: preloading starts as early.
 */
export const SHAKA_SEEK_TOLERANCE_SECONDS = 2;

/** One request Shaka will make: a URL and, for segments inside one file, a byte range. */
export type SegmentRequest = { uri: string; start: number; end: number | null };

/** The parts of Shaka's manifest this reads (shaka.extern.Manifest, Variant, Stream, SegmentIndex, SegmentReference). */
type ByteRangeRef = { getUris: () => string[]; getStartByte: () => number; getEndByte: () => number | null };
type SegmentRef = ByteRangeRef & {
  getStartTime: () => number;
  getEndTime: () => number;
  initSegmentReference?: ByteRangeRef | null;
};
type SegmentIndexLike = { find: (time: number) => number | null; get: (position: number) => SegmentRef | null };
export type StreamLike = {
  id: number;
  height?: number;
  segmentIndex: SegmentIndexLike | null;
  createSegmentIndex?: () => Promise<void>;
};
export type VariantLike = {
  id: number;
  bandwidth: number;
  allowedByApplication?: boolean;
  allowedByKeySystem?: boolean;
  video: StreamLike | null;
  audio: StreamLike | null;
};

/**
 * The variant adaptive playback lands on with the cap: the same audio as now, a picture no taller than `maxHeight`,
 * the best of those that needs no more bandwidth than the current one (else the lightest under the cap).
 */
export function recapVariant(variants: VariantLike[], activeId: number | null, maxHeight: number): VariantLike | null {
  const playable = variants.filter((v) => v.allowedByApplication !== false && v.allowedByKeySystem !== false);
  const active = playable.find((v) => v.id === activeId) ?? null;
  const candidates = playable.filter(
    (v) => (!active?.audio || v.audio?.id === active.audio.id) && (v.video?.height ?? 0) <= maxHeight,
  );
  if (candidates.length === 0) return active;
  const budget = active?.bandwidth ?? Number.POSITIVE_INFINITY;
  const within = candidates.filter((v) => v.bandwidth <= budget).sort((a, b) => b.bandwidth - a.bandwidth);
  return within[0] ?? [...candidates].sort((a, b) => a.bandwidth - b.bandwidth)[0];
}

function request(ref: ByteRangeRef): SegmentRequest | null {
  const uri = ref.getUris()[0];
  return uri ? { uri, start: ref.getStartByte(), end: ref.getEndByte() } : null;
}

/** The requests for `stream` from `time` to `time + seconds`: its init segment, then each media segment. */
export async function streamRequests(stream: StreamLike | null, time: number, seconds: number): Promise<SegmentRequest[]> {
  if (!stream) return [];
  if (!stream.segmentIndex && stream.createSegmentIndex) await stream.createSegmentIndex().catch(() => {});
  const index = stream.segmentIndex;
  if (!index) return [];
  let position = index.find(time);
  const out: SegmentRequest[] = [];
  let first = true;
  while (position !== null) {
    const ref = index.get(position);
    if (!ref) break;
    if (first && ref.initSegmentReference) {
      const init = request(ref.initSegmentReference);
      if (init) out.push(init);
    }
    first = false;
    const media = request(ref);
    if (media) out.push(media);
    if (ref.getEndTime() >= time + seconds) break;
    position += 1;
  }
  return out;
}

/** The requests that will play `seconds` from `time` in the capped variant, video and audio. */
export async function recapSegmentRequests(
  variants: VariantLike[],
  activeId: number | null,
  time: number,
  options: { maxHeight?: number; seconds?: number } = {},
): Promise<SegmentRequest[]> {
  const variant = recapVariant(variants, activeId, options.maxHeight ?? RECAP_VIDEO_MAX_HEIGHT);
  if (!variant) return [];
  const from = Math.max(0, time - SHAKA_SEEK_TOLERANCE_SECONDS);
  const seconds = (options.seconds ?? RECAP_PRELOAD_SECONDS) + (time - from);
  const [video, audio] = await Promise.all([streamRequests(variant.video, from, seconds), streamRequests(variant.audio, from, seconds)]);
  return [...video, ...audio];
}

/** The key a request is remembered by, so one already fetched is not fetched again. */
export function segmentKey(r: SegmentRequest): string {
  return `${r.uri}|${r.start}-${r.end ?? ""}`;
}

/**
 * Fetches the requests into the HTTP cache, the bytes thrown away. Same credentials and range as Shaka's own fetch, so
 * its request matches the cached one. Failures are ignored: Shaka then just fetches it itself.
 */
export async function warmSegments(requests: SegmentRequest[], signal?: AbortSignal): Promise<void> {
  await Promise.all(
    requests.map(async (r) => {
      const ranged = r.start > 0 || r.end !== null;
      try {
        const res = await fetch(r.uri, {
          credentials: "same-origin",
          headers: ranged ? { Range: `bytes=${r.start}-${r.end ?? ""}` } : undefined,
          signal,
        });
        await res.arrayBuffer();
      } catch {
        // Shaka asks for it itself on the seek.
      }
    }),
  );
}
