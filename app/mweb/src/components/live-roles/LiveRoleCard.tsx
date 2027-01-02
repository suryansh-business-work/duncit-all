import { Box, ButtonBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { motion, radii, spacing, typography } from '@duncit/auth-tokens';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';
import { livePlace, ROLE_META, type LiveRoleGroup } from './liveRoleGroups';

const DISC = 40;
const COMPACT_DISC = 28;
const TOUCH_TARGET = 44;

const LINE_SX = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;

interface Props {
  group: LiveRoleGroup;
  /** One line, while the page is scrolled and the bottom menu is away. */
  compact: boolean;
  onOpen: () => void;
}

/**
 * One part's live strip: what it is, which pod, and how many have arrived. Two
 * or more pods under one part read as a count and open as a list.
 */
export default function LiveRoleCard({ group, compact, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { Icon, labelKey } = ROLE_META[group.role];
  const label = t(labelKey);
  const pod = group.pods[0];
  const single = group.pods.length === 1;
  const title = single ? pod.title : t('mweb.liveRoles.eventCount', { vars: { count: group.pods.length } });
  const detail = single ? [formatTime(pod.starts_at), livePlace(pod)].filter(Boolean).join(' · ') : '';
  // A guest is not shown how many others have arrived.
  const count =
    single && group.role !== 'ticket'
      ? t('mweb.liveRoles.presentShort', { vars: { present: pod.attended_count, total: pod.guest_count } })
      : '';
  const disc = compact ? COMPACT_DISC : DISC;

  return (
    <ButtonBase
      data-testid={`live-card-${group.role}`}
      data-compact={compact || undefined}
      onClick={onOpen}
      aria-label={[label, title, detail, count].filter(Boolean).join(', ')}
      sx={(theme) => ({
        width: '100%',
        minHeight: TOUCH_TARGET,
        display: 'flex',
        alignItems: 'center',
        gap: `${spacing.md}px`,
        textAlign: 'left',
        px: `${spacing.md}px`,
        py: `${compact ? spacing.sm : spacing.md}px`,
        borderRadius: `${radii.lg}px`,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
        color: 'text.primary',
        boxShadow: `0 6px 16px ${alpha(theme.palette.common.black, theme.palette.mode === 'dark' ? 0.45 : 0.14)}`,
        transition: `transform ${motion.press}ms ${EASE_STANDARD}`,
        '&:active': { transform: `scale(${motion.pressScale})` },
        '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
        [REDUCED_MOTION]: { transition: 'none' },
      })}
    >
      <Box
        aria-hidden
        sx={{
          width: disc,
          height: disc,
          flexShrink: 0,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'action.hover',
          color: 'primary.main',
        }}
      >
        <Icon fontSize="small" />
      </Box>
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        {!compact && (
          <Typography component="span" sx={{ ...LINE_SX, fontSize: typography.size.min, fontWeight: 600, color: 'primary.main' }}>
            {label}
          </Typography>
        )}
        <Typography component="span" sx={{ ...LINE_SX, fontSize: typography.size.body, fontWeight: 600 }}>
          {title}
        </Typography>
        {!compact && detail && (
          <Typography component="span" sx={{ ...LINE_SX, fontSize: typography.size.hint, color: 'text.secondary' }}>
            {detail}
          </Typography>
        )}
      </Box>
      {count && (
        <Typography component="span" data-testid={`live-card-${group.role}-count`} sx={{ flexShrink: 0, fontSize: typography.size.body, fontWeight: 700 }}>
          {count}
        </Typography>
      )}
      <ChevronRightIcon aria-hidden fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
    </ButtonBase>
  );
}
