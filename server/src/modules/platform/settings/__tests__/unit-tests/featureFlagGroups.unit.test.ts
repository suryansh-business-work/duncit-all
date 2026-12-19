import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  FLAG_GROUP,
  FLAG_PARENT,
  GROUP_FLAGS,
  ONBOARDING_FLAGS,
  SUPPORT_FLAG,
  SUPPORT_FLAGS,
  appStudioParent,
  parentOfSystemFlag,
} from "../../featureFlagGroups";
import { effectiveStates } from "../../featureFlag.hierarchy";
import { STUDIO_APP_FLAGS } from "../../studioAppFlags";
import { STUDIO_OPTION_FLAGS } from "../../studioOptionFlags";

/** The apps' copy of the Support keys (@duncit/utils), read as text (rule 40). */
const UTILS_TWIN = readFileSync(
  resolve(__dirname, "../../../../../../../packages/utils/src/support-flags.ts"),
  "utf8",
);

const GROUP_KEYS = new Set<string>(Object.values(FLAG_GROUP));

describe("feature flag groups catalogue", () => {
  it("puts every flag under a real group, and never a group under a group", () => {
    for (const [child, parent] of Object.entries(FLAG_PARENT)) {
      expect(parent && GROUP_KEYS.has(parent)).toBe(true);
      expect(GROUP_KEYS.has(child)).toBe(false);
    }
    for (const seed of GROUP_FLAGS) expect(parentOfSystemFlag(seed.key)).toBeNull();
  });

  it("seeds a row for every group except E-commerce, which is the existing product switch", () => {
    const seeded = new Set(GROUP_FLAGS.map((seed) => seed.key));
    expect(seeded.has(FLAG_GROUP.ECOMMERCE)).toBe(false);
    expect(seeded.size).toBe(GROUP_KEYS.size - 1);
    for (const seed of GROUP_FLAGS) {
      expect(seed.enabled).toBe(true);
      expect(seed.description).toMatch(/every feature in this group is off/);
    }
  });

  it("files each studio's option and app flags under that studio's group", () => {
    expect(parentOfSystemFlag("studio_venue_dashboard")).toBe(FLAG_GROUP.STUDIO_VENUE);
    expect(parentOfSystemFlag("studio_brand_orders")).toBe(FLAG_GROUP.STUDIO_BRAND);
    expect(parentOfSystemFlag("app_studio_host_banners")).toBe(FLAG_GROUP.STUDIO_HOST);
    expect(parentOfSystemFlag("app_studio_brand_returns")).toBe(FLAG_GROUP.STUDIO_BRAND);
    for (const seed of [...STUDIO_OPTION_FLAGS, ...STUDIO_APP_FLAGS]) {
      expect(parentOfSystemFlag(seed.key)).toMatch(/^studio_(venue|host|brand|club)$/);
    }
  });

  it("finds no studio group for a key that names no studio", () => {
    expect(appStudioParent("app_studio_unknown_page")).toBeNull();
    expect(appStudioParent("app")).toBeNull();
    expect(parentOfSystemFlag("not_a_flag")).toBeNull();
  });

  it("seeds every Support micro flag ON under the Support group, with a name and description", () => {
    expect(SUPPORT_FLAGS.map((seed) => seed.key).sort()).toEqual(Object.values(SUPPORT_FLAG).sort());
    for (const seed of SUPPORT_FLAGS) {
      expect(parentOfSystemFlag(seed.key)).toBe(FLAG_GROUP.SUPPORT);
      expect(seed.enabled).toBe(true);
      expect(seed.name.length).toBeGreaterThan(2);
      expect(seed.description).toMatch(/Off,/);
    }
  });

  it("seeds Strategic Onboarding, External Lead Discovery and the CRM sync ON, as switches under the Onboarding group", () => {
    expect(ONBOARDING_FLAGS.map((seed) => seed.key)).toEqual(["strategic_onboarding", "external_lead_discovery", "strategic_crm_sync"]);
    for (const seed of ONBOARDING_FLAGS) {
      expect(parentOfSystemFlag(seed.key)).toBe(FLAG_GROUP.ONBOARDING);
      expect(seed.enabled).toBe(true);
      expect(seed.description).toMatch(/Off,/);
    }
    expect(GROUP_FLAGS.find((seed) => seed.key === FLAG_GROUP.ONBOARDING)?.name).toBe("Onboarding");
  });

  it("matches the apps' Support keys in @duncit/utils one for one", () => {
    const twin = Object.fromEntries(
      [...UTILS_TWIN.matchAll(/^ {2}([A-Z_]+): '([a-z_]+)',/gm)].map((m) => [m[1], m[2]]),
    );
    expect(twin).toEqual({ ...SUPPORT_FLAG });
  });
});

describe("effectiveStates", () => {
  it("is on only while a flag and its group are both on", () => {
    const states = effectiveStates([
      { key: "support", enabled: false },
      { key: "support_sos", enabled: true, parent_key: "support" },
      { key: "ai", enabled: true },
      { key: "ask_duncit", enabled: true, parent_key: "ai" },
      { key: "tour_guide", enabled: false, parent_key: "ai" },
      { key: "orphan", enabled: true, parent_key: "missing_group" },
      { key: "loose", enabled: true, parent_key: null },
      { key: "unset", enabled: null },
    ]);
    expect(Object.fromEntries(states)).toEqual({
      support: false,
      support_sos: false,
      ai: true,
      ask_duncit: true,
      tour_guide: false,
      orphan: false,
      loose: true,
      unset: false,
    });
  });
});
