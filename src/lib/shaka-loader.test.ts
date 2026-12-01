import { describe, expect, it } from "vitest";
import type { ShakaGlobal } from "./shaka-types";
import { installPolyfills } from "./shaka-loader";

describe("installPolyfills", () => {
  it("installs Shaka's polyfills and then Safari's legacy FairPlay patch, once", () => {
    const calls: string[] = [];
    const shaka = {
      polyfill: {
        installAll: () => calls.push("installAll"),
        PatchedMediaKeysApple: { install: (enableUninstall?: boolean) => calls.push(`apple:${enableUninstall}`) },
      },
    } as unknown as ShakaGlobal;
    installPolyfills(shaka);
    installPolyfills(shaka);
    expect(calls).toEqual(["installAll", "apple:true"]);
  });
});
