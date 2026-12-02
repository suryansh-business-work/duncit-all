import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  COLOR_THEME_IDS,
  DEFAULT_COLOR_MODE,
  DEFAULT_COLOR_THEME,
  colorThemeUpdate,
  colorThemesToPub,
  normalizeColorThemeId,
  normalizeEnabledColorThemes,
} from "../../color-themes";

const TOKENS = resolve(__dirname, "../../../../../../../packages/auth-tokens/tokens.json");

describe("colour theme ids", () => {
  it("match the catalogue the apps paint from, in the same order", () => {
    const tokens = JSON.parse(readFileSync(TOKENS, "utf8"));
    expect([...COLOR_THEME_IDS]).toEqual(Object.keys(tokens.colorThemes));
    expect(DEFAULT_COLOR_THEME).toBe(tokens.colorThemeDefaults.theme);
    expect(DEFAULT_COLOR_MODE).toBe(tokens.colorThemeDefaults.mode.toUpperCase());
  });
});

describe("normalizeColorThemeId", () => {
  it("keeps a known id, trimmed", () => {
    expect(normalizeColorThemeId(" ocean ")).toBe("ocean");
  });

  it("resets blank and null to the default", () => {
    expect(normalizeColorThemeId("")).toBe("violet");
    expect(normalizeColorThemeId(null)).toBe("violet");
    expect(normalizeColorThemeId(undefined)).toBe("violet");
  });

  it("refuses an unknown id with BAD_USER_INPUT", () => {
    expect(() => normalizeColorThemeId("rose")).toThrow('Unknown colour theme "rose"');
    try {
      normalizeColorThemeId("rose");
    } catch (error) {
      expect((error as { extensions?: { code?: string } }).extensions?.code).toBe("BAD_USER_INPUT");
    }
  });
});

describe("normalizeEnabledColorThemes", () => {
  it("dedupes, trims and returns catalogue order", () => {
    expect(normalizeEnabledColorThemes(["ocean", " violet", "ocean", ""])).toEqual(["violet", "ocean"]);
  });

  it("treats null and empty as every theme (stored as [])", () => {
    expect(normalizeEnabledColorThemes(null)).toEqual([]);
    expect(normalizeEnabledColorThemes([])).toEqual([]);
  });

  it("refuses the whole list when one id is unknown", () => {
    expect(() => normalizeEnabledColorThemes(["ocean", "rose"])).toThrow('Unknown colour theme "rose"');
  });
});

describe("colorThemeUpdate", () => {
  it("leaves out every field the input leaves out", () => {
    expect(colorThemeUpdate({})).toEqual({});
  });

  it("validates each field it is given", () => {
    expect(
      colorThemeUpdate({ default_color_theme: "teal", default_color_mode: "SYSTEM", enabled_color_themes: ["teal", "violet"] }),
    ).toEqual({ default_color_theme: "teal", default_color_mode: "SYSTEM", enabled_color_themes: ["violet", "teal"] });
  });

  it("resets a null mode to DARK and a blank theme to violet", () => {
    expect(colorThemeUpdate({ default_color_mode: null, default_color_theme: "" })).toEqual({
      default_color_mode: "DARK",
      default_color_theme: "violet",
    });
  });

  it("refuses an unknown theme before anything is stored", () => {
    expect(() => colorThemeUpdate({ default_color_theme: "rose" })).toThrow("Unknown colour theme");
  });
});

describe("colorThemesToPub", () => {
  it("fills the defaults for a document saved before colour themes existed", () => {
    expect(colorThemesToPub({})).toEqual({
      default_color_theme: "violet",
      default_color_mode: "DARK",
      enabled_color_themes: [],
    });
  });

  it("answers stored values and drops ids the catalogue no longer has", () => {
    expect(
      colorThemesToPub({ default_color_theme: "berry", default_color_mode: "LIGHT", enabled_color_themes: ["berry", "rose"] }),
    ).toEqual({ default_color_theme: "berry", default_color_mode: "LIGHT", enabled_color_themes: ["berry"] });
  });

  it("falls back when a stored theme or mode is no longer valid", () => {
    expect(colorThemesToPub({ default_color_theme: "rose", default_color_mode: "SEPIA" })).toMatchObject({
      default_color_theme: "violet",
      default_color_mode: "DARK",
    });
  });
});
