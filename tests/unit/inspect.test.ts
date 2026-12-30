import { describe, expect, it } from "vitest";
import { inspectImage } from "@/modules/assets/inspect";

const buffer = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  ).buffer;
const zeros = (n: number) => new Array<number>(n).fill(0);

describe("inspectImage", () => {
  it("reads PNG", () => {
    const png = buffer([0x89], "PNG", [13, 10, 26, 10], [0, 0, 0, 13], "IHDR", [0, 0, 2, 0], [0, 0, 1, 0]);
    expect(inspectImage(png)).toEqual({ mimeType: "image/png", width: 512, height: 256 });
  });
  it("reads JPEG, skipping earlier segments", () => {
    const jpeg = buffer([0xff, 0xd8, 0xff, 0xe0, 0, 4, 9, 9, 0xff, 0xc2, 0, 11, 8, 1, 0, 2, 0, 3, 0, 0]);
    expect(inspectImage(jpeg)).toEqual({ mimeType: "image/jpeg", width: 512, height: 256 });
  });
  it("reads the three WEBP variants", () => {
    const riff = ["RIFF", zeros(4), "WEBP"] as const;
    const lossy = buffer(...riff, "VP8 ", zeros(10), [0, 2, 0, 1]);
    const bits = 511 | (255 << 14);
    const lossless = buffer(
      ...riff, "VP8L", zeros(4), [0x2f],
      [bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, bits >>> 24], zeros(8),
    );
    const extended = buffer(...riff, "VP8X", zeros(8), [255, 1, 0], [255, 0, 0]);
    for (const file of [lossy, lossless, extended]) {
      expect(inspectImage(file)).toEqual({ mimeType: "image/webp", width: 512, height: 256 });
    }
  });
  it("rejects SVG, truncated and empty files", () => {
    expect(inspectImage(buffer("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(inspectImage(buffer([0xff, 0xd8, 0xff]))).toBeNull();
    expect(inspectImage(buffer([]))).toBeNull();
  });
});
