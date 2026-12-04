import { GraphQLError } from "graphql";

/**
 * Admin → Branding → Colour themes: which colour theme and mode members see
 * before they choose one in Sidebar → Appearance (mWeb, the member app, the
 * CRM app), and which themes the picker offers.
 *
 * The ids mirror `colorThemes` in `@duncit/auth-tokens`, which the server
 * cannot import; `color-themes.unit.test.ts` reads that file and fails when the
 * two lists drift.
 */
export const COLOR_THEME_IDS = [
  "violet",
  "duncitRed",
  "coral",
  "saffron",
  "emerald",
  "teal",
  "ocean",
  "indigo",
  "berry",
] as const;

export const DEFAULT_COLOR_THEME = "violet";

/** The mode before a choice: fixed light, fixed dark, or follow the device. */
export const COLOR_MODE_DEFAULTS = new Set(["LIGHT", "DARK", "SYSTEM"]);
export const DEFAULT_COLOR_MODE = "DARK";

const KNOWN = new Set<string>(COLOR_THEME_IDS);

const badInput = (message: string) =>
  new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } });

/** A theme id from the catalogue; blank resets to the bundled default. */
export function normalizeColorThemeId(value: string | null | undefined): string {
  const id = (value ?? "").trim();
  if (!id) return DEFAULT_COLOR_THEME;
  if (!KNOWN.has(id)) throw badInput(`Unknown colour theme "${id}"`);
  return id;
}

/**
 * The themes the picker offers, deduplicated and in catalogue order. Empty
 * means every theme; an unknown id is refused rather than silently dropped.
 */
export function normalizeEnabledColorThemes(list: readonly string[] | null | undefined): string[] {
  const ids = (list ?? []).map((id) => id.trim()).filter(Boolean);
  const unknown = ids.find((id) => !KNOWN.has(id));
  if (unknown) throw badInput(`Unknown colour theme "${unknown}"`);
  return COLOR_THEME_IDS.filter((id) => ids.includes(id));
}

export interface ColorThemeInput {
  default_color_theme?: string | null;
  default_color_mode?: string | null;
  enabled_color_themes?: readonly string[] | null;
}

/** The colour-theme part of a branding update; a field left out is left as stored. */
export function colorThemeUpdate(input: ColorThemeInput): Record<string, unknown> {
  const update: Record<string, unknown> = {};
  if (input.default_color_theme !== undefined) {
    update.default_color_theme = normalizeColorThemeId(input.default_color_theme);
  }
  // GraphQL's ColorModeDefault enum already limits the value; null resets it.
  if (input.default_color_mode !== undefined) {
    update.default_color_mode = input.default_color_mode ?? DEFAULT_COLOR_MODE;
  }
  if (input.enabled_color_themes !== undefined) {
    update.enabled_color_themes = normalizeEnabledColorThemes(input.enabled_color_themes);
  }
  return update;
}

/** The stored values as the `branding` query answers them, defaults filled in. */
export function colorThemesToPub(doc: {
  default_color_theme?: string | null;
  default_color_mode?: string | null;
  enabled_color_themes?: readonly string[] | null;
}) {
  const theme = doc.default_color_theme ?? "";
  const mode = doc.default_color_mode ?? "";
  return {
    default_color_theme: KNOWN.has(theme) ? theme : DEFAULT_COLOR_THEME,
    default_color_mode: COLOR_MODE_DEFAULTS.has(mode) ? mode : DEFAULT_COLOR_MODE,
    enabled_color_themes: (doc.enabled_color_themes ?? []).filter((id) => KNOWN.has(id)),
  };
}
