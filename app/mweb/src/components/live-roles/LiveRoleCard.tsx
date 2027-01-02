import { Box, ButtonBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import { motion, neutral, radii, spacing, typography } from '@duncit/auth-tokens';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { REDUCED_MOTION, transformEase } from '../../theme/motion';
import { liveCardText } from './liveCardText';
import LiveDot from './LiveDot';
import type { LiveRoleGroup } from './liveRoleGroups';
import { LINE_SX, liveText, TOUCH_TARGET } from './liveStyles';
import LiveThumb from './LiveThumb';

const THUMB = 50;
const ACTION = 48;
const COMPACT = 32;
const SHADOW = `0 4px 14px ${alpha(neutral[900], 0.16)}`;

interface Props {
  group: LiveRoleGroup;
  /** One line, while the page is scrolled and the bottom menu is away. */
  compact: boolean;
  onOpen: () => void;
}

/**
 * One role's live strip: the pod's picture, what is live, and the way in. Two or
 * more pods under one role read as a count, and open as a list. While the page
 * is read it keeps only the picture, the name and the button.
 */
export default function LiveRoleCard({ group, compact, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const text = liveCardText(group, { t, formatTime, now: Date.now() });
  const action = compact ? COMPACT : ACTION;

  return (
    <ButtonBase
      data-testid={`live-card-${group.role}`}
      data-compact={compact || undefined}
      onClick={onOpen}
      aria-label={[text.line, text.title, text.sub].filter(Boolean).join(', ')}
      sx={(theme) => ({
        width: '100%',
        minHeight: TOUCH_TARGET,
        display: 'flex',
        alignItems: 'center',
        gap: `${spacing.md}px`,
        textAlign: 'left',
        px: `${compact ? spacing.sm : spacing.md}px`,
        py: `${compact ? spacing.sm : spacing.lg}px`,
        borderRadius: `${radii.lg}px`,
        bgcolor: 'background.paper',
        color: 'text.primary',
        boxShadow: SHADOW,
        transition: transformEase(motion.press),
        '&:active': { transform: `scale(${motion.pressScale})` },
        '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
        [REDUCED_MOTION]: { transition: 'none' },
      })}
    >
      <LiveThumb url={group.pods[0].image_url} size={compact ? COMPACT : THUMB} />
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        {!compact && (
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: `${spacing.xs}px` }}>
            <LiveDot />
            <Typography
              component="span"
              sx={{ ...liveText(typography.size.min, typography.weight.bold, 'success.main'), ...LINE_SX, lineHeight: '15px' }}
            >
              {text.line}
            </Typography>
          </Box>
        )}
        <Typography
          component="span"
          sx={{ ...liveText(typography.size.body, typography.weight.extrabold), ...LINE_SX, lineHeight: '19px' }}
        >
          {text.title}
        </Typography>
        {!compact && text.sub && (
          <Typography
            component="span"
            sx={{ ...liveText(typography.size.min, typography.weight.regular, 'text.secondary'), ...LINE_SX, lineHeight: '15px' }}
          >
            {text.sub}
          </Typography>
        )}
      </Box>
      <Box
        component="span"
        data-testid={`live-card-${group.role}-action`}
        sx={{
          width: action,
          height: action,
          flexShrink: 0,
          borderRadius: `${radii.lg}px`,
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
        }}
      >
        {text.action ? (
          <Typography
            component="span"
            sx={liveText(compact ? typography.size.min : typography.size.hint, typography.weight.extrabold, 'inherit')}
          >
            {text.action}
          </Typography>
        ) : (
          <QrCode2Icon aria-hidden sx={{ fontSize: compact ? 18 : 26 }} />
        )}
      </Box>
    </ButtonBase>
  );
}
