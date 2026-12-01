import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link as RouterLink } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect } from '@duncit/forms';
import { InfoRow, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Timeline } from '../../../composition/timeline';
import { clock, pixels } from '../../../shared/format';
import { optionsOf } from '../../../shared/labels';
import { SIMULATOR_PATHS } from '../../../shared/paths';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import EditorDialog from '../../EditorDialog';
import { QUALITY_KEY } from '../../labels';
import { ESTIMATE, RENDER_VIDEO } from '../../queries';

const schema = z.object({ quality: z.enum(['STANDARD', 'HIGH']) });

type Values = z.infer<typeof schema>;

interface Props {
  id: string;
  timeline: Timeline;
  /** Nothing is waiting to be saved, so what the server counts is what is on screen. */
  saved: boolean;
  /** Saves what is waiting; false when it could not. */
  flush: () => Promise<boolean>;
  onClose: () => void;
}

function Estimate({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(ESTIMATE, { variables: { id }, fetchPolicy: 'network-only' });
  const estimate = data?.simulatorVideoEstimate;
  return (
    <QueryGuard loading={loading} error={error}>
      {estimate && (
        <>
          <InfoRow label={t('simulatorEditor.render.length')} value={clock(estimate.video_seconds * 1000)} />
          <InfoRow label={t('simulatorEditor.render.time')} value={t('simulatorEditor.render.minutes', { vars: { count: estimate.render_minutes } })} />
          <InfoRow label={t('simulatorEditor.render.file')} value={t('simulatorEditor.render.megabytes', { vars: { count: estimate.output_mb } })} />
        </>
      )}
    </QueryGuard>
  );
}

/** What a render would take, and the button that asks for one. It renders the saved timeline, so what is waiting is saved first. */
export default function RenderDialog({ id, timeline, saved, flush, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [queued, setQueued] = useState(false);
  const { run, busy } = useSimulatorAction('SimulatorEditor');
  const [render] = useMutation(RENDER_VIDEO);
  const { control, handleSubmit } = useForm<Values>({ resolver: zodResolver(schema) as Resolver<Values>, defaultValues: { quality: 'STANDARD' } });
  const submit = handleSubmit(async ({ quality }) => {
    const asked = await run('render', async () => (await flush()) && render({ variables: { id, input: { quality } } }));
    if (asked) setQueued(true);
  });
  const empty = timeline.clips.length === 0;
  return (
    <EditorDialog title={t('simulatorEditor.render.title')} onClose={onClose}>
      <Stack component="form" noValidate spacing={2} onSubmit={submit}>
        <InfoRow label={t('simulatorEditor.render.size')} value={pixels(timeline.width, timeline.height)} />
        {saved && <Estimate id={id} />}
        <RhfSelect control={control} name="quality" label={t('simulatorEditor.render.quality')} hint={t('simulatorEditor.render.qualityHint')} options={optionsOf(QUALITY_KEY, t)} data-testid="simulator-render-quality" />
        {empty && <Alert severity="info">{t('simulatorEditor.render.empty')}</Alert>}
        {queued && (
          <Alert
            severity="success"
            action={
              <DuncitButton size="small" component={RouterLink} to={SIMULATOR_PATHS.renders}>
                {t('simulatorEditor.render.open')}
              </DuncitButton>
            }
          >
            {t('simulatorEditor.render.queued')}
          </Alert>
        )}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" loading={busy} disabled={empty || queued} data-testid="simulator-render-run">
            {t('simulatorEditor.render.run')}
          </DuncitButton>
        </Stack>
      </Stack>
    </EditorDialog>
  );
}
