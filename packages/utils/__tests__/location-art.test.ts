import { describe, expect, it } from "vitest";

import { LOCATION_ART_RATIO, locationAskArt } from "../src/location-art";

describe("the location ask drawing", () => {
  it("is one whole svg in the shape it says it is", () => {
    const art = locationAskArt("light");
    expect(
      art.startsWith(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 300">',
      ),
    ).toBe(true);
    expect(art.endsWith("</svg>")).toBe(true);
    expect(art).not.toContain("${");
    expect(LOCATION_ART_RATIO).toBeCloseTo(340 / 300);
  });

  it("changes only its ground and tiles between light and dark", () => {
    const light = locationAskArt("light");
    const dark = locationAskArt("dark");
    expect(light).toContain('fill="#e9e1f8"');
    expect(dark).toContain('fill="#241d33"');
    expect(dark).not.toContain("#e9e1f8");
    expect(dark.length).toBe(light.length);
  });
});
