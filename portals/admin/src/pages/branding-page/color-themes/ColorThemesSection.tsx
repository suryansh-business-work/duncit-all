import { Stack, Typography } from '@mui/material';
import { colorThemes } from '@duncit/auth-tokens';
import { ColorModeChoice, ColorThemeSwatches, type ColorModeChoiceValue } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { BrandingFormState } from '../queries';

interface Props {
  form: BrandingFormState;
  setForm: (next: BrandingFormState) => void;
}

/** Every bundled theme as a swatch: its light-mode CTA fill. */
const SWATCHES = Object.entries(colorThemes).map(([id, theme]) => ({ id, color: theme.light.primary }));
const ALL_IDS = SWATCHES.map((swatch) => swatch.id);

type DefaultMode = BrandingFormState['default_color_mode'];
const TO_CHOICE: Record<DefaultMode, ColorModeChoiceValue> = { LIGHT: 'light', DARK: 'dark', SYSTEM: 'system' };
const FROM_CHOICE: Record<ColorModeChoiceValue, DefaultMode> = { light: 'LIGHT', dark: 'DARK', system: 'SYSTEM' };

/**
 * Branding → Colour themes: the theme and mode members see before choosing one
 * in Sidebar → Appearance, and which themes the picker offers. The server
 * stores an empty "offered" list for "every theme", so ticking all of them
 * saves as empty; the default theme is always offered and cannot be unticked.
 */
export default function ColorThemesSection({ form, setForm }: Readonly<Props>) {
  const { t } = useTranslation();
  const offered = form.enabled_color_themes.length === 0 ? ALL_IDS : form.enabled_color_themes;

  const setOffered = (ids: string[]) => {
    const withDefault = ALL_IDS.filter((id) => id === form.default_color_theme || ids.includes(id));
    setForm({ ...form, enabled_color_themes: withDefault.length === ALL_IDS.length ? [] : withDefault });
  };

  const setDefaultTheme = (id: string) => {
    // A default that is not on the offered list joins it.
    const list = form.enabled_color_themes;
    const enabled = list.length === 0 || list.includes(id) ? list : ALL_IDS.filter((v) => v === id || list.includes(v));
    setForm({ ...form, default_color_theme: id, enabled_color_themes: enabled });
  };

  return (
    <Stack spacing={3}>
      <Stack spacing={1}>
        <Typography variant="subtitle2" component="h3">{t('admin.branding.defaultColorTheme')}</Typography>
        <ColorThemeSwatches
          themes={SWATCHES}
          value={form.default_color_theme}
          onChange={setDefaultTheme}
          label={t('admin.branding.defaultColorTheme')}
          testIdPrefix="branding-default-theme"
        />
      </Stack>

      <Stack spacing={1} sx={{ maxWidth: 420 }}>
        <Typography variant="subtitle2" component="h3">{t('admin.branding.defaultColorMode')}</Typography>
        <ColorModeChoice
          value={TO_CHOICE[form.default_color_mode]}
          onChange={(mode) => setForm({ ...form, default_color_mode: FROM_CHOICE[mode] })}
          label={t('admin.branding.defaultColorMode')}
          testIdPrefix="branding-default-mode"
        />
      </Stack>

      <Stack spacing={1}>
        <Typography variant="subtitle2" component="h3">{t('admin.branding.offeredColorThemes')}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('admin.branding.offeredColorThemesHint')}
        </Typography>
        <ColorThemeSwatches
          multiple
          themes={SWATCHES}
          value={offered}
          locked={[form.default_color_theme]}
          onChange={setOffered}
          label={t('admin.branding.offeredColorThemes')}
          testIdPrefix="branding-offered-theme"
        />
      </Stack>
    </Stack>
  );
}
