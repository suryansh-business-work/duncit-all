import { CircularProgress, Stack, Typography } from '@mui/material';
import { MEDIA_SCRIM } from '@duncit/utils';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  icon: React.ReactNode;
  label: string;
  /** The button's accessible name; the visible label under it is often a count. */
  ariaLabel?: string;
  /** Count shown under the disc (join spots, likes, comments). Label-only
   * actions (save, share, open) carry no caption — the icon says it. */
  caption?: string;
  onClick: () => void;
  active?: boolean;
  loading?: boolean;
  /** Drawn as unavailable yet still pressable — the press explains why. */
  dimmed?: boolean;
  tooltip?: string;
  /** Optional separate tap on the count/label (e.g. like count → who-liked list). */
  onLabelClick?: () => void;
  testId?: string;
}

/** The count under the disc; `clickable` when it opens something. */
const captionSx = (clickable: boolean) => ({
  border: 0,
  py: 0,
  px: 0.75,
  borderRadius: 999,
  bgcolor: MEDIA_SCRIM.text,
  color: 'common.white',
  fontWeight: 600,
  fontSize: '0.6875rem',
  cursor: clickable ? 'pointer' : 'default',
});

export default function ExploreActionButton({
  icon,
  ariaLabel,
  caption,
  onClick,
  active,
  loading,
  dimmed,
  tooltip,
  onLabelClick,
  testId,
}: Readonly<Props>) {
  const { t } = useTranslation();
  let captionNode: React.ReactNode = null;
  if (caption && onLabelClick) {
    // A count that opens something (who liked) is a real button (2.1.1).
    captionNode = (
      <Typography
        data-testid={`${testId}-count`}
        variant="caption"
        component="button"
        aria-label={t('mweb.a11y.seeLikes', { vars: { count: caption } })}
        onClick={onLabelClick}
        sx={captionSx(true)}
      >
        {caption}
      </Typography>
    );
  } else if (caption) {
    captionNode = (
      <Typography variant="caption" sx={captionSx(false)}>
        {caption}
      </Typography>
    );
  }
  return (
    <Stack data-testid={testId} spacing={0.25} sx={{
      alignItems: "center"
    }}>
      <DuncitIconButton
        data-testid={testId ? `${testId}-button` : undefined}
        onClick={onClick}
        disabled={loading}
        aria-label={ariaLabel}
        aria-disabled={dimmed || undefined}
        title={tooltip}
        sx={{
          width: 44,
          height: 44,
          minHeight: 44,
          opacity: dimmed ? 0.5 : 1,
          bgcolor: active ? 'secondary.main' : MEDIA_SCRIM.control,
          color: 'common.white',
          backdropFilter: 'blur(10px)',
          '&:hover': { bgcolor: active ? 'secondary.main' : MEDIA_SCRIM.text },
        }}
      >
        {loading ? <CircularProgress size={19} color="inherit" /> : icon}
      </DuncitIconButton>
      {captionNode}
    </Stack>
  );
}
