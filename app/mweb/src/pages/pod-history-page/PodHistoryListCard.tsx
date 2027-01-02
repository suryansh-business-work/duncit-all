import { Link as RouterLink } from 'react-router';
import { Box, Chip, ListItemButton, Stack, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { ambientDateFormatter } from '@duncit/app-settings';
import { radii, spacing } from '@duncit/auth-tokens';
import { coverImageUrl, podHistoryStatusKey } from '@duncit/utils';
import { DateBlock } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import PodHistoryCover from './PodHistoryCover';
import { STATUS_CHIP } from './statusChip';
import type { PodHistoryItem } from './queries';

/** One booking in the list: its photo first, then the day, the title and when
 * it was joined. Native twin: PodHistoryCard. */
export default function PodHistoryListCard({ item }: Readonly<{ item: PodHistoryItem }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const pod = item.pod;
  const when = pod?.pod_date_time;
  const formatter = ambientDateFormatter();

  return (
    <ListItemButton
      component={RouterLink}
      to={`/pod-history/${item.id}`}
      data-testid={`pod-history-card-${item.id}`}
      sx={{
        ...SURFACE_SX,
        borderRadius: `${radii.xl}px`,
        overflow: 'hidden',
        flexDirection: 'column',
        alignItems: 'stretch',
        p: 0,
        '&:hover': { bgcolor: 'background.paper' },
      }}
    >
      <PodHistoryCover src={coverImageUrl(pod?.pod_images_and_videos)}>
        <Chip size="small" color={STATUS_CHIP[item.status].color} label={t(podHistoryStatusKey(item))} />
      </PodHistoryCover>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', p: `${spacing.card}px` }}>
        {when && <DateBlock day={formatter.formatPattern(when, 'dd')} month={formatter.formatPattern(when, 'MMM')} />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 17, fontWeight: 700 }}>
            {pod?.pod_title ?? t('mweb.podHistory.pod')}
          </Typography>
          {when && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {formatDateTime(when)}
            </Typography>
          )}
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {t('mweb.podHistory.joinedOn', { vars: { date: formatDateTime(item.joined_at) } })}
          </Typography>
        </Box>
        <ChevronRightIcon sx={{ color: 'text.secondary' }} />
      </Stack>
    </ListItemButton>
  );
}
