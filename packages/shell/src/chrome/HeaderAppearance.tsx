import { useState } from 'react';
import { Box, Popover, Stack, Tooltip, Typography } from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import PaletteRoundedIcon from '@mui/icons-material/PaletteRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { useColorMode } from '@duncit/theme';
import { ColorModeChoice, ColorThemeSwatches } from '@duncit/ui';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The header's colour control. A portal that offers colour themes (the CRM
 * portal, in step with the CRM app's Settings › Appearance) gets a palette
 * button opening Light · Dark · System and the themes; every other portal keeps
 * its one-tap light/dark switch.
 */
export function HeaderAppearance() {
  const colorMode = useColorMode();
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // The provider names a theme exactly when the portal offers colour themes.
  const { colorTheme } = colorMode;

  if (!colorTheme) {
    return (
      <Tooltip title={`Switch to ${colorMode.mode === 'light' ? 'dark' : 'light'} mode`}>
        <DuncitIconButton size="small" onClick={colorMode.toggle} aria-label={t('shell.chrome.toggleColorMode')} data-testid="shell-header-color-mode">
          {colorMode.mode === 'light' ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
    );
  }

  const swatches = colorMode.colorThemeIds.map((id) => ({ id, color: colorMode.colorThemeColors[id] }));
  return (
    <>
      <Tooltip title={t('shell.chrome.appearance')}>
        <DuncitIconButton
          size="small"
          onClick={(event) => setAnchor(event.currentTarget)}
          aria-label={t('shell.chrome.appearance')}
          aria-haspopup="dialog"
          aria-expanded={anchor ? 'true' : 'false'}
          data-testid="shell-header-appearance"
        >
          <PaletteRoundedIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': t('shell.chrome.appearance') } }}
      >
        <Stack spacing={2} sx={{ p: 2, width: 340, maxWidth: '100vw' }} data-testid="shell-appearance-panel">
          <Typography component="h2" sx={{ fontSize: 16, fontWeight: 600 }}>
            {t('shell.chrome.appearance')}
          </Typography>
          <ColorModeChoice value={colorMode.preference} onChange={colorMode.setPreference} testIdPrefix="shell-appearance-mode" />
          <Box>
            <ColorThemeSwatches
              themes={swatches}
              value={colorTheme}
              onChange={colorMode.setColorTheme}
              testIdPrefix="shell-appearance-theme"
            />
          </Box>
        </Stack>
      </Popover>
    </>
  );
}
