import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { STUDIO_APP_FLAGS } from "../../studioAppFlags";

/** The Studio catalogue the apps filter by these flags. */
const CATALOGUE = resolve(__dirname, "../../../../../../../packages/utils/src/studio-catalogue.ts");

describe("STUDIO_APP_FLAGS", () => {
  it("names exactly the app flags the Studio catalogue gates its options with", () => {
    const source = readFileSync(CATALOGUE, "utf8");
    // Type & Capacity and Opening hours were one page: they share its flag, so a flag switched off keeps hiding both.
    const catalogueFlags = [...new Set([...source.matchAll(/appFlag: '([a-z_]+)'/g)].map((match) => match[1]))].sort();
    expect(catalogueFlags).toHaveLength(14);
    expect(STUDIO_APP_FLAGS.map((flag) => flag.key).sort()).toEqual(catalogueFlags);
  });

  it("seeds every flag on, named and described for the Admin table", () => {
    for (const flag of STUDIO_APP_FLAGS) {
      expect(flag.enabled).toBe(true);
      expect(flag.name).toMatch(/^App Studio: /);
      expect(flag.description).toContain("Partner app always shows it");
    }
    expect(new Set(STUDIO_APP_FLAGS.map((flag) => flag.key)).size).toBe(STUDIO_APP_FLAGS.length);
  });
});
