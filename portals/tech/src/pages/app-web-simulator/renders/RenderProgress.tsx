import { LinearProgress, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../shared/labels';
import { RENDER_PENDING, RENDER_STATUS_COLOR, RENDER_STATUS_KEY } from './labels';
import type { RenderRow } from './queries';

/** Where a render stands; how far it is while it is being made. */
export default function RenderProgress({ render }: Readonly<{ render: Pick<RenderRow, 'status' | 'progress' | 'project_name'> }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
      <StatusChip status={render.status} colorMap={RENDER_STATUS_COLOR} label={labelOf(RENDER_STATUS_KEY, render.status, t)} />
      {RENDER_PENDING.has(render.status) && (
        <>
          <LinearProgress
            variant="determinate"
            value={render.progress}
            aria-label={t('simulatorStudio.renders.progress', { vars: { name: render.project_name } })}
            sx={{ flex: 1 }}
          />
          <Typography variant="caption">{t('simulatorStudio.renders.percent', { vars: { percent: render.progress } })}</Typography>
        </>
      )}
    </Stack>
  );
}
