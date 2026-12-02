import { isColorModePreference, type ColorModePreference } from '@duncit/utils';
import { getItem, setItem } from '@/services/secure-storage';

/** What the member picked in Sidebar → Appearance: a fixed mode, or follow the device. */
export type ThemePref = ColorModePreference;

const KEY = 'duncit.theme';
const COLOR_THEME_KEY = 'duncit.color_theme';

/** Read the persisted mode, or null when nothing (valid) was saved. */
export async function getThemePref(): Promise<ThemePref | null> {
  const value = await getItem(KEY);
  return isColorModePreference(value) ? value : null;
}

export async function setThemePref(value: ThemePref): Promise<void> {
  await setItem(KEY, value);
}

/** Read the persisted colour theme id, or null when none was picked. */
export async function getColorThemePref(): Promise<string | null> {
  return getItem(COLOR_THEME_KEY);
}

export async function setColorThemePref(id: string): Promise<void> {
  await setItem(COLOR_THEME_KEY, id);
}
