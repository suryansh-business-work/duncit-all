import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { EM_DASH } from '@duncit/table';
import { InfoRow, SectionCard } from '@duncit/ui';
import { asDecimal } from '../../common/format';
import type { ClickstreamTimelineEvent } from '../queries';
import type { WireComponent } from './replay-data';

interface Props {
  /** The component picked on the wireframe, if any. */
  picked: WireComponent | null;
  /** The last event at or before the player's time. */
  current: ClickstreamTimelineEvent | null;
}

/** What is under the cursor on the wireframe, and what the session was doing at this moment. */
export default function ComponentInspector({ picked, current }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('analytics.clickstream.replay.inspector')}>
      <Stack spacing={1.5} data-testid="clickstream-inspector">
        {picked ? (
          <Stack spacing={0.5} data-testid="clickstream-inspector-picked">
            <InfoRow label={t('analytics.clickstream.col.component')} value={picked.id} />
            <InfoRow label={t('analytics.clickstream.replay.position')} value={`${asDecimal(picked.x)}, ${asDecimal(picked.y)}`} />
            <InfoRow label={t('analytics.clickstream.replay.size')} value={`${asDecimal(picked.w)} × ${asDecimal(picked.h)}`} />
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {t('analytics.clickstream.replay.inspectHint')}
          </Typography>
        )}
        {current && (
          <Stack spacing={0.5} data-testid="clickstream-inspector-current">
            <Typography variant="subtitle2">{t('analytics.clickstream.replay.currentEvent')}</Typography>
            <InfoRow label={t('analytics.clickstream.col.event')} value={current.event_name} />
            <InfoRow label={t('analytics.clickstream.col.screen')} value={current.screen_name || EM_DASH} />
            <InfoRow label={t('analytics.clickstream.col.component')} value={current.component_id || EM_DASH} />
            <InfoRow label={t('analytics.clickstream.replay.componentType')} value={current.component_type || EM_DASH} />
            {current.error_code && <InfoRow label={t('analytics.clickstream.col.errorCode')} value={current.error_code} />}
          </Stack>
        )}
      </Stack>
    </SectionCard>
  );
}
