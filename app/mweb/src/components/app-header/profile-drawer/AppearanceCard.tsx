import { Box, Stack, Typography } from '@mui/material';
import PaletteRoundedIcon from '@mui/icons-material/PaletteRounded';
import { colorThemeDefaults, colorThemes, spacing } from '@duncit/auth-tokens';
import { ColorModeChoice, ColorThemeSwatches } from '@duncit/ui';
import { colorThemeName } from '@duncit/app-settings';
import { SURFACE_SX } from '../../../theme';
import { useColorMode } from '../../../ColorModeContext';
import { useTranslation } from '../../../i18n/useTranslation';

const THEMES: Record<string, { light: { primary: string }; dark: { primary: string } }> = colorThemes;

/**
 * Sidebar → Appearance, above Log out: Light · Dark · System, then the colour
 * themes the admin offers. Each swatch shows the theme's fill in the mode on
 * screen, so what is picked is what is painted. A festive look that pins the
 * mode greys the mode out and says why. Native twin: Sidebar/SidebarAppearance.
 */
export default function AppearanceCard() {
  const { t } = useTranslation();
  const appearance = useColorMode();
  // `themeIds` is built from the catalogue, so every id has a palette.
  const swatches = appearance.themeIds.map((id) => ({ id, color: THEMES[id][appearance.mode].primary }));
  const showReset = appearance.themeId !== colorThemeDefaults.theme;

  return (
    <Box data-testid="sidebar-appearance" sx={{ px: `${spacing.screen}px`, pt: 1.5 }}>
      <Box sx={{ ...SURFACE_SX, p: 2 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
          <PaletteRoundedIcon sx={{ color: 'accent.main' }} aria-hidden />
          <Typography component="h2" sx={{ fontSize: 16, fontWeight: 600 }}>
            {t('ui.appearance.title')}
          </Typography>
        </Stack>

        <ColorModeChoice
          value={appearance.preference}
          onChange={appearance.setPreference}
          disabled={appearance.locked}
          testIdPrefix="appearance-mode"
        />
        {appearance.locked ? (
          <Typography sx={{ mt: 0.75, fontSize: 12, color: 'text.secondary' }}>
            {t('ui.appearance.lockedByOccasion')}
          </Typography>
        ) : null}

        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 2, minHeight: 44 }}>
          <Box>
            <Typography component="h3" sx={{ fontSize: 14, fontWeight: 600 }}>
              {t('ui.appearance.colourTheme')}
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{t('ui.appearance.colourThemeHint')}</Typography>
          </Box>
          {showReset ? (
            <Typography
              component="button"
              type="button"
              data-testid="appearance-theme-reset"
              onClick={() => appearance.setTheme(colorThemeDefaults.theme)}
              sx={{
                border: 0,
                bgcolor: 'transparent',
                color: 'accent.main',
                font: 'inherit',
                fontSize: 13,
                fontWeight: 600,
                minHeight: 44,
                px: 1,
                cursor: 'pointer',
                flex: '0 0 auto',
              }}
            >
              {t('ui.appearance.resetTo', { vars: { name: colorThemeName(t, colorThemeDefaults.theme) } })}
            </Typography>
          ) : null}
        </Stack>
        <Box sx={{ mt: 1.25 }}>
          <ColorThemeSwatches
            themes={swatches}
            value={appearance.themeId}
            onChange={appearance.setTheme}
            testIdPrefix="appearance-theme"
          />
        </Box>
      </Box>
    </Box>
  );
}
