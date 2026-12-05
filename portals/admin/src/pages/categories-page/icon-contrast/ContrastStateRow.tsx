import { Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { colorThemeName } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import {
  ICON_MIN_CONTRAST,
  worstContrast,
  type ContrastState,
  type Ground,
  type StateContrast,
} from './iconContrast';
import type { IconColorState } from './useIconColor';

const PREVIEW = 36;
const MARK = 26;

/** The state names, each key written out so the translation check sees it. */
const STATE_LABEL: Record<ContrastState, (t: (key: string) => string) => string> = {
  light: (t) => t('admin.categories.contrast.light'),
  dark: (t) => t('admin.categories.contrast.dark'),
  selected: (t) => t('admin.categories.contrast.selected'),
};

interface ResultProps {
  color: IconColorState;
  worst: StateContrast | null;
}

/** What was measured: the ratio against the worst ground, or why there is none. */
function ContrastResult({ color, worst }: Readonly<ResultProps>) {
  const { t } = useTranslation();
  if (color.status === 'none') {
    return <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('admin.categories.contrast.themed')}</Typography>;
  }
  if (color.status === 'loading') {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <CircularProgress size={14} aria-hidden />
        <Typography variant="caption">{t('admin.categories.contrast.checking')}</Typography>
      </Stack>
    );
  }
  if (color.status === 'error') {
    return <Chip size="small" variant="outlined" color="warning" label={t('admin.categories.contrast.unreadable')} />;
  }
  if (!color.color) {
    return <Chip size="small" variant="outlined" color="warning" label={t('admin.categories.contrast.transparent')} />;
  }
  if (!worst) {
    return <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('admin.categories.contrast.unmeasurable')}</Typography>;
  }
  const vars = { ratio: worst.ratio.toFixed(2), theme: colorThemeName(t, worst.theme), min: ICON_MIN_CONTRAST };
  return (
    <Chip
      size="small"
      variant="outlined"
      color={worst.pass ? 'success' : 'error'}
      label={t(worst.pass ? 'admin.categories.contrast.pass' : 'admin.categories.contrast.fail', { vars })}
    />
  );
}

interface Props {
  state: ContrastState;
  /** The image this state shows (blank or a non-image = the theme draws the icon). */
  image: string;
  color: IconColorState;
  grounds: readonly Ground[];
}

/** One tile state: a preview on its worst ground, and the measured ratio. */
export default function ContrastStateRow({ state, image, color, grounds }: Readonly<Props>) {
  const { t } = useTranslation();
  const worst = color.status === 'ready' && color.color ? worstContrast(color.color, grounds) : null;
  const previewGround = worst?.ground ?? grounds[0]?.color;

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }} data-testid={`icon-contrast-${state}`}>
      <Box
        aria-hidden
        sx={{
          width: PREVIEW,
          height: PREVIEW,
          flexShrink: 0,
          borderRadius: 1,
          border: 1,
          borderColor: 'divider',
          display: 'grid',
          placeItems: 'center',
          bgcolor: previewGround,
        }}
      >
        {color.status !== 'none' && (
          <Box component="img" src={image} alt="" sx={{ width: MARK, height: MARK, borderRadius: '50%', objectFit: 'cover' }} />
        )}
      </Box>
      <Typography variant="body2" sx={{ minWidth: 96, fontWeight: 600 }}>
        {STATE_LABEL[state](t)}
      </Typography>
      <ContrastResult color={color} worst={worst} />
    </Stack>
  );
}
