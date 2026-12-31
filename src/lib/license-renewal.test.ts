import { describe, expect, it } from "vitest";
import { licenceRefused, LicenseRenewal, MIN_RENEWED_MS } from "./license-renewal";

describe("LicenseRenewal", () => {
  it("renews at once while playing, and waits while paused", () => {
    expect(new LicenseRenewal().expire(true)).toBe("renew");
    const paused = new LicenseRenewal();
    expect(paused.expire(false)).toBe("wait");
    expect(paused.waiting).toBe(true);
    // Shaka may report the same expiry again.
    expect(paused.expire(false)).toBe("ignore");
  });

  it("renews again hours later, but not a licence that ran out at once", () => {
    let now = 0;
    const r = new LicenseRenewal(() => now);
    r.expire(true);
    r.begin();
    expect(r.renewing).toBe(true);
    expect(r.expire(true)).toBe("ignore");
    r.loaded();
    r.done();
    now += MIN_RENEWED_MS - 1;
    expect(r.expire(true)).toBe("fail");
    now += 3 * 3600_000;
    expect(r.expire(true)).toBe("renew");
  });

  it("fails when the new licence has already run out", () => {
    const r = new LicenseRenewal();
    r.expire(true);
    r.begin();
    r.loaded();
    expect(r.expire(true)).toBe("fail");
  });

  it("does nothing more once stopped", () => {
    const r = new LicenseRenewal();
    r.expire(false);
    r.stop();
    r.done();
    expect(r.waiting).toBe(false);
    expect(r.expire(true)).toBe("fail");
  });
});

describe("licenceRefused", () => {
  const failed = (status: number) => ({ code: 6007, data: [{ code: 1001, data: ["https://x", status, "{}"] }] });
  it("is a 403 from the licence server only", () => {
    expect(licenceRefused(failed(403))).toBe(true);
    expect(licenceRefused(failed(401))).toBe(false);
    expect(licenceRefused(failed(500))).toBe(false);
    expect(licenceRefused({ code: 6007, data: [{ code: 1002, data: ["https://x"] }] })).toBe(false);
    expect(licenceRefused({ code: 6014, data: [] })).toBe(false);
    expect(licenceRefused(null)).toBe(false);
  });
});
