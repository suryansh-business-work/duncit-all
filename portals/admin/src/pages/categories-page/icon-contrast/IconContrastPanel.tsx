import { useEffect, useId, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Paper, Stack, Typography } from '@mui/material';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { ICON_CONTRAST_BRANDING } from '../queries';
import ContrastStateRow from './ContrastStateRow';
import {
  CONTRAST_STATES,
  ICON_MIN_CONTRAST,
  contrastGrounds,
  imageForState,
  isImageIcon,
  type ContrastBranding,
  type ContrastState,
} from './iconContrast';
import { useIconColor, type IconColorState } from './useIconColor';

/** Shown on every row until Branding says which themes and tile colours to measure against. */
const CHECKING: IconColorState = { status: 'loading', color: null };

interface Props {
  /** The light mode icon: an image URL, an icon name or an emoji. */
  light: string;
  /** The dark mode image; blank = the light one is shown there too. */
  dark: string;
}

/**
 * Colour contrast of a category's light and dark mode images on the light tile,
 * the dark tile and the selected tile, worst case across every colour theme
 * members can pick. Shown only once there is an image to measure.
 */
export default function IconContrastPanel({ light, dark }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const lightColor = useIconColor(light);
  const darkColor = useIconColor(dark);
  const { data, loading, error } = useQuery<{ branding: ContrastBranding }>(ICON_CONTRAST_BRANDING, {
    fetchPolicy: 'cache-first',
  });
  // Without Branding the bundled palettes of every theme are measured instead.
  const grounds = useMemo(() => contrastGrounds(data?.branding), [data]);
  useEffect(() => {
    if (error) logs.portal.admin.error('categories', 'IconContrastPanel', { error });
  }, [error]);

  if (!isImageIcon(light.trim()) && !isImageIcon(dark.trim())) return null;

  const rowColor = (state: ContrastState): IconColorState => {
    const own = state === 'light' || !dark.trim() ? lightColor : darkColor;
    return loading && own.status !== 'none' ? CHECKING : own;
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="group" aria-labelledby={titleId} data-testid="icon-contrast">
      <Typography id={titleId} variant="subtitle2">
        {t('admin.categories.contrast.title')}
      </Typography>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 1 }}>
        {t('admin.categories.contrast.hint', { vars: { min: ICON_MIN_CONTRAST } })}
      </Typography>
      <Stack spacing={1} aria-live="polite">
        {CONTRAST_STATES.map((state) => (
          <ContrastStateRow
            key={state}
            state={state}
            image={imageForState(state, light, dark)}
            color={rowColor(state)}
            grounds={grounds[state]}
          />
        ))}
      </Stack>
    </Paper>
  );
}
