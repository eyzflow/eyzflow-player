import { describe, expect, it, vi } from "vitest";
import { ViewerAuthorization } from "./viewer-authorization";

describe("ViewerAuthorization", () => {
  it("is the key alone without getAuthorization", async () => {
    const auth = new ViewerAuthorization();
    auth.update("Bearer a");
    expect(await auth.refresh()).toBe(true);
    expect(auth.current).toBe("Bearer a");
  });

  it("takes the app's newer value and keeps it over re-renders with the same key", async () => {
    const auth = new ViewerAuthorization();
    const source = async () => "Bearer b";
    auth.update("Bearer a", source);
    expect(await auth.refresh()).toBe(true);
    auth.update("Bearer a", source);
    expect(auth.current).toBe("Bearer b");
    auth.update("Bearer c", source);
    expect(auth.current).toBe("Bearer c");
  });

  it("asks once for calls at the same time", async () => {
    const source = vi.fn(async () => "Bearer b");
    const auth = new ViewerAuthorization();
    auth.update("Bearer a", source);
    await Promise.all([auth.refresh(), auth.refresh()]);
    expect(source).toHaveBeenCalledTimes(1);
    await auth.refresh();
    expect(source).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["throws", () => { throw new Error("x"); }],
    ["rejects", () => Promise.reject(new Error("x"))],
    ["never answers", () => new Promise<string>(() => {})],
  ])("keeps the last value when the app %s", async (_, source) => {
    const auth = new ViewerAuthorization(5);
    auth.update("Bearer a", source);
    expect(await auth.refresh()).toBe(false);
    expect(auth.current).toBe("Bearer a");
  });

  it("keeps the last value when the viewer has none any more: the server decides", async () => {
    const auth = new ViewerAuthorization();
    auth.update("Bearer a", () => null);
    expect(await auth.refresh()).toBe(true);
    expect(auth.current).toBe("Bearer a");
  });

  it("drops an answer for the viewer before", async () => {
    let answer: (v: string) => void = () => {};
    const auth = new ViewerAuthorization();
    auth.update("Bearer a", () => new Promise<string>((r) => { answer = r; }));
    const asked = auth.refresh();
    await Promise.resolve();
    auth.update("Bearer other");
    answer("Bearer a2");
    await asked;
    expect(auth.current).toBe("Bearer other");
  });
});
