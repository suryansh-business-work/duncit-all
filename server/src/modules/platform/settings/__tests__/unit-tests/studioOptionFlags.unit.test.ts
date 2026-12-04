import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SHIPPED_CLIENT_KEYS } from "@modules/platform/localization/shipped-keys";
import {
  STUDIO_FLAG_ROLES,
  STUDIO_OPTION_FLAGS,
  STUDIO_OPTION_FLAGS_BY_STUDIO,
  STUDIO_OPTION_ROWS,
  studioOfFlag,
  studioOptionFlagKey,
  type StudioFlagStudio,
} from "../../studioOptionFlags";
import { STUDIO_APP_FLAGS } from "../../studioAppFlags";

/** The Studio catalogue every surface renders (@duncit/utils), read as text (rule 40). */
const CATALOGUE = readFileSync(
  resolve(__dirname, "../../../../../../../packages/utils/src/studio-catalogue.ts"),
  "utf8",
);
const STUDIOS: StudioFlagStudio[] = ["VENUE", "HOST", "ECOMM", "CLUB"];

const ROW = /key: '([a-z-]+)', label: '([A-Za-z]+)', hint: '([A-Za-z]+)'/;
const rowOf = (text: string) => {
  const match = ROW.exec(text);
  return match ? [match[1], match[2], match[3]] : null;
};
const VERIFICATION = rowOf(CATALOGUE.slice(CATALOGUE.indexOf("const VERIFICATION")));
const WITHDRAWAL = rowOf(CATALOGUE.slice(CATALOGUE.indexOf("const WITHDRAWAL")));

/** [key, label, hint] of each option of one studio, in catalogue order. */
function catalogueRows(studio: StudioFlagStudio): (string[] | null)[] {
  const start = CATALOGUE.indexOf(`  ${studio}: [`);
  const end = CATALOGUE.indexOf("\n  ],", start);
  return CATALOGUE.slice(start, end)
    .split("\n")
    .flatMap((line) => {
      if (line.includes("VERIFICATION(")) return [VERIFICATION];
      if (line.trim() === "WITHDRAWAL,") return [WITHDRAWAL];
      return line.includes("option({") ? [rowOf(line)] : [];
    });
}

describe("STUDIO_OPTION_ROWS", () => {
  it.each(STUDIOS)("lists exactly the %s Studio options of the shared catalogue, in order", (studio) => {
    const rows = catalogueRows(studio);
    expect(rows.length).toBeGreaterThan(5);
    expect(STUDIO_OPTION_ROWS[studio].map((row) => [...row])).toEqual(rows);
  });

  it("names copy the apps really ship, for every option's label and hint", () => {
    for (const row of Object.values(STUDIO_OPTION_ROWS).flat()) {
      expect(SHIPPED_CLIENT_KEYS[`mweb.studioOptions.${row[1]}`]).toBeTruthy();
      expect(SHIPPED_CLIENT_KEYS[`mweb.studioOptions.${row[2]}`]).toBeTruthy();
    }
  });
});

describe("STUDIO_OPTION_FLAGS", () => {
  it("keys each flag like studioOptionFlagKey in @duncit/utils: studio word, option key, underscores", () => {
    expect(studioOptionFlagKey("VENUE", "price-rules")).toBe("studio_venue_price_rules");
    expect(studioOptionFlagKey("ECOMM", "orders")).toBe("studio_brand_orders");
    expect(studioOptionFlagKey("CLUB", "auto-pods")).toBe("studio_club_auto_pods");
    expect(studioOptionFlagKey("HOST", "share")).toBe("studio_host_share");
  });

  it("seeds one flag per option, ON, unique and never clashing with the app-only flags", () => {
    const keys = STUDIO_OPTION_FLAGS.map((flag) => flag.key);
    expect(keys).toHaveLength(Object.values(STUDIO_OPTION_ROWS).flat().length);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((key) => /^studio_[a-z_]+$/.test(key))).toBe(true);
    expect(STUDIO_OPTION_FLAGS.every((flag) => flag.enabled)).toBe(true);
    const appKeys = new Set(STUDIO_APP_FLAGS.map((flag) => flag.key));
    expect(keys.filter((key) => appKeys.has(key))).toEqual([]);
  });

  it("names and describes each flag with the option's own words and where it shows", () => {
    const calendar = STUDIO_OPTION_FLAGS_BY_STUDIO.VENUE.find((flag) => flag.key === "studio_venue_calendar");
    const label = SHIPPED_CLIENT_KEYS["mweb.studioOptions.venueCalendar"];
    const hint = SHIPPED_CLIENT_KEYS["mweb.studioOptions.venueCalendarHint"];
    expect(calendar?.name).toBe(`Studio: Venue Studio > ${label}`);
    expect(calendar?.description).toBe(
      `${hint}. Shows Venue Studio > ${label} in the Partner app, mobile web and the mobile app. ` +
        "Off, the option is hidden from the Studio menu, its All options page and Studio search on all three. " +
        "Switched from the Venues console's Studio Options page.",
    );
    expect(STUDIO_OPTION_FLAGS_BY_STUDIO.ECOMM[0].description).toContain("Products console");
    expect(STUDIO_OPTION_FLAGS_BY_STUDIO.CLUB[0].name).toMatch(/^Studio: Club Admin Studio > /);
    expect(STUDIO_OPTION_FLAGS_BY_STUDIO.HOST[0].description).toContain("Hosts console");
  });

  it("tells which studio a flag belongs to, and null for any other key", () => {
    expect(studioOfFlag("studio_host_withdrawal")).toBe("HOST");
    expect(studioOfFlag("studio_venue_withdrawal")).toBe("VENUE");
    expect(studioOfFlag("studio_brand_orders")).toBe("ECOMM");
    expect(studioOfFlag("app_studio_venue_calendar")).toBeNull();
    expect(studioOfFlag("studio_club_unknown")).toBeNull();
  });
});

describe("STUDIO_FLAG_ROLES", () => {
  it("lets each studio's console and Tech switch it, and no partner role", () => {
    expect(STUDIO_FLAG_ROLES.VENUE).toEqual(expect.arrayContaining(["ALL_VENUES_ACCESS", "TECH_MANAGER", "SUPER_ADMIN"]));
    expect(STUDIO_FLAG_ROLES.HOST).toEqual(expect.arrayContaining(["ALL_HOSTS_ACCESS", "ONBOARDING_MANAGER"]));
    expect(STUDIO_FLAG_ROLES.CLUB).toContain("ALL_CLUB_ADMINS_ACCESS");
    expect(STUDIO_FLAG_ROLES.ECOMM).toContain("PRODUCTS_MANAGER");
    expect(STUDIO_FLAG_ROLES.VENUE).not.toContain("ALL_HOSTS_ACCESS");
    for (const roles of Object.values(STUDIO_FLAG_ROLES)) {
      for (const partner of ["HOST", "VENUE_OWNER", "CLUB_ADMIN", "ECOMM_MANAGER", "USER"]) expect(roles).not.toContain(partner);
      expect(new Set(roles).size).toBe(roles.length);
    }
  });
});
