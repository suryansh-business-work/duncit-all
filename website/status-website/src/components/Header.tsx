import { Box, Chip, IconButton, Stack, Typography } from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import SearchIcon from '@mui/icons-material/Search';
import { MAIN_SITE_URL } from '../config/server';
import type { ColorMode } from '../hooks/useColorMode';
import { useTranslation } from '../i18n';
import type { StatusEnvironment } from '../types';

interface HeaderProps {
  appName: string;
  logoUrl: string;
  environment: StatusEnvironment | null;
  mode: ColorMode;
  onToggleMode: () => void;
}

export default function Header({
  appName,
  logoUrl,
  environment,
  mode,
  onToggleMode,
}: Readonly<HeaderProps>) {
  const { t } = useTranslation();
  const toggleLabel =
    mode === 'dark' ? t('status.board.switchToLight') : t('status.board.switchToDark');
  return (
    <Stack
      direction="row"
      component="header"
      sx={{
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 2,
        mb: 4
      }}>
      <Stack direction="row" spacing={1.75} sx={{
        alignItems: "center"
      }}>
        <Box
          component="img"
          src={logoUrl}
          alt={appName}
          sx={{ height: 40, width: 'auto', maxWidth: 140, borderRadius: 2, objectFit: 'contain' }}
        />
        <Box>
          <Stack direction="row" spacing={1} sx={{
            alignItems: "center"
          }}>
            <Typography variant="h4" component="h1">
              {t('status.board.title', { vars: { app: appName } })}
            </Typography>
            {environment === 'staging' && (
              <Chip label={t('status.board.staging')} color="warning" size="small" />
            )}
          </Stack>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t('status.board.subtitle', { vars: { app: appName } })}
          </Typography>
        </Box>
      </Stack>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
        <IconButton component="a" href={`${MAIN_SITE_URL}/search`} aria-label={t('status.board.searchDuncit')} color="inherit">
          <SearchIcon />
        </IconButton>
        <IconButton onClick={onToggleMode} aria-label={toggleLabel} color="inherit">
          {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
        </IconButton>
      </Stack>
    </Stack>
  );
}
