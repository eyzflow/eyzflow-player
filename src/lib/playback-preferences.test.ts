import { describe, expect, it } from "vitest";
import { adBitrateKbps, audioPreference, bitrateRestrictions, defaultThumbnailsUrl, matchesLanguage, startupAbr } from "./playback-preferences";

describe("matchesLanguage", () => {
  it("ignores region and case", () => {
    expect(matchesLanguage("de-DE", "de")).toBe(true);
    expect(matchesLanguage("DE", "de-at")).toBe(true);
    expect(matchesLanguage("fr", "de")).toBe(false);
  });
  it("matches three-letter codes", () => {
    expect(matchesLanguage("deu", "de")).toBe(true);
    expect(matchesLanguage("fre", "fr")).toBe(true);
    expect(matchesLanguage("dut", "nl-BE")).toBe(true);
  });
  it("never matches missing or undetermined languages", () => {
    expect(matchesLanguage("und", "und")).toBe(false);
    expect(matchesLanguage("", "de")).toBe(false);
    expect(matchesLanguage("de", undefined)).toBe(false);
  });
});

describe("audioPreference", () => {
  it("is null without a language", () => {
    expect(audioPreference("")).toBeNull();
    expect(audioPreference(undefined)).toBeNull();
  });
  it("keeps Shaka's other defaults", () => {
    expect(audioPreference("fr")).toEqual({ language: "fr", role: "", label: "", channelCount: 2, codec: "" });
  });
});

describe("bitrateRestrictions", () => {
  it("caps the bandwidth", () => {
    expect(bitrateRestrictions(5_000_000)).toEqual({ maxBandwidth: 5_000_000 });
  });
  it("ignores missing or invalid caps", () => {
    expect(bitrateRestrictions(undefined)).toBeNull();
    expect(bitrateRestrictions(0)).toBeNull();
    expect(bitrateRestrictions(Number.NaN)).toBeNull();
  });
});

describe("startupAbr", () => {
  it("starts from the given bitrate without the browser's network hint", () => {
    expect(startupAbr(20_000_000)).toEqual({ defaultBandwidthEstimate: 20_000_000, useNetworkInformation: false });
    expect(startupAbr(2_500_000.6)).toEqual({ defaultBandwidthEstimate: 2_500_001, useNetworkInformation: false });
  });
  it("keeps the player's own start for missing or invalid values", () => {
    expect(startupAbr(undefined)).toBeNull();
    expect(startupAbr(null)).toBeNull();
    expect(startupAbr(0)).toBeNull();
    expect(startupAbr(-1)).toBeNull();
    expect(startupAbr(Number.NaN)).toBeNull();
    expect(startupAbr(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

it("builds the default thumbnails url", () => {
  expect(defaultThumbnailsUrl("https://stream.eyzflow.com", "abc")).toBe("https://stream.eyzflow.com/abc/thumbnails/thumbnail.vtt");
});

describe("adBitrateKbps", () => {
  it("picks ads at startBitrate, in kbit/s", () => {
    expect(adBitrateKbps(20_000_000)).toBe(20_000);
    expect(adBitrateKbps(2_500_400)).toBe(2_500);
  });

  it("leaves the choice to IMA without a valid startBitrate", () => {
    for (const value of [undefined, null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(adBitrateKbps(value)).toBeNull();
    }
    expect(adBitrateKbps(undefined, 5_000_000)).toBeNull();
  });

  it("keeps under a maxBitrate cap", () => {
    expect(adBitrateKbps(20_000_000, 5_000_000)).toBe(5_000);
    expect(adBitrateKbps(2_000_000, 5_000_000)).toBe(2_000);
    expect(adBitrateKbps(20_000_000, 0)).toBe(20_000);
  });
});
