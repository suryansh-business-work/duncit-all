import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FLAG_GROUP, parentOfSystemFlag } from "../../featureFlagGroups";
import { VENUE_SMART_FLAG } from "../../featureFlagKeys";
import { VENUE_SMART_FLAGS } from "../../venueSmartFlags";

/** The apps' copy of the Venue Smart keys (@duncit/utils), read as text (rule 40). */
const UTILS_TWIN = readFileSync(
  resolve(__dirname, "../../../../../../../packages/utils/src/venue-smart-flags.ts"),
  "utf8",
);

describe("Venue Smart feature flags", () => {
  it("seeds exactly one row per Venue Smart key, each named and described", () => {
    expect(VENUE_SMART_FLAGS.map((seed) => seed.key).sort()).toEqual(Object.values(VENUE_SMART_FLAG).sort());
    for (const seed of VENUE_SMART_FLAGS) {
      expect(seed.name).toMatch(/^Venue Smart: /);
      expect(seed.description).toMatch(/Off,/);
    }
  });

  it("seeds every one OFF, so the new features wait for a deliberate switch-on", () => {
    expect(VENUE_SMART_FLAGS.every((seed) => seed.enabled === false)).toBe(true);
  });

  it("files every one under the Venue Studio group", () => {
    for (const seed of VENUE_SMART_FLAGS) expect(parentOfSystemFlag(seed.key)).toBe(FLAG_GROUP.STUDIO_VENUE);
  });

  it("matches the apps' Venue Smart keys in @duncit/utils one for one", () => {
    const twin = Object.fromEntries(
      [...UTILS_TWIN.matchAll(/^ {2}([A-Z_]+): '([a-z_]+)',/gm)].map((m) => [m[1], m[2]]),
    );
    expect(twin).toEqual({ ...VENUE_SMART_FLAG });
  });
});
