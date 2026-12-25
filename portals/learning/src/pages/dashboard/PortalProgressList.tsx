import { Link as RouterLink } from 'react-router';
import { Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount, formatHours, formatStorage, secondsToHours } from '../../lib/format';
import { percentOf, portalName, portalPath } from '../../lib/learning';
import type { LearningPortalProgress } from '../../lib/types';

/** One bar per console: how many of its videos are done, with a link into it. */
export default function PortalProgressList({ portals }: Readonly<{ portals: readonly LearningPortalProgress[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('learning.portalsProgress.title')} subtitle={t('learning.portalsProgress.subtitle')}>
      <Stack component="ul" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} aria-label={t('learning.portalsProgress.title')}>
        {portals.map((entry) => {
          const name = portalName(t, entry);
          return (
            <li key={entry.portal}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
                <Link component={RouterLink} to={portalPath(entry.portal)} underline="hover" variant="subtitle2">
                  {name}
                </Link>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t('learning.portalsProgress.volume', {
                    vars: { hours: formatHours(secondsToHours(entry.seconds_total)), size: formatStorage(entry.bytes_total) ?? t('learning.video.sizeUnknown') },
                  })}
                </Typography>
              </Stack>
              <LabeledProgress
                value={percentOf(entry.videos_completed, entry.videos_total)}
                label={t('learning.portalsProgress.barLabel', { vars: { portal: name, done: entry.videos_completed, total: entry.videos_total } })}
                text={t('learning.portalsProgress.count', { vars: { done: formatCount(entry.videos_completed), total: formatCount(entry.videos_total) } })}
              />
            </li>
          );
        })}
      </Stack>
    </SectionCard>
  );
}
