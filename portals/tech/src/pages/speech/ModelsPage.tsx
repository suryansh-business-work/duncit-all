import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardActions, CardContent, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { ACTIVATE_MODEL, BENCHMARK_MODEL, DOWNLOAD_MODEL, REMOVE_MODEL, SPEECH_JOBS, WHISPER_MODELS, type JobRow, type ModelView } from './queries';
import { useAction } from './shared';

const POLL_MS = 5000;

interface CardProps {
  model: ModelView;
  pending: string;
  onDownload: (model: ModelView) => void;
  onActivate: (model: ModelView) => void;
  onRemove: (model: ModelView) => void;
  onBenchmark: (model: ModelView) => void;
}

function Chips({ model }: Readonly<{ model: ModelView }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {model.active ? <Chip size="small" color="primary" label={t('speech.models.active')} /> : null}
      {model.loaded ? <Chip size="small" color="success" label={t('speech.models.loaded')} /> : null}
      <Chip size="small" variant="outlined" label={model.installed ? t('speech.models.installed') : t('speech.models.notInstalled')} />
      {model.can_translate ? null : <Chip size="small" variant="outlined" label={t('speech.models.noTranslate')} />}
    </Stack>
  );
}

function ModelCard({ model, pending, onDownload, onActivate, onRemove, onBenchmark }: Readonly<CardProps>) {
  const { t } = useTranslation();
  const busy = pending !== '';
  return (
    <Card variant="outlined" data-testid={`model-${model.name}`} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ flex: 1 }}>
        <Stack spacing={1}>
          <Typography variant="h6" component="h2">
            {model.name}
          </Typography>
          <Chips model={model} />
          <Typography variant="body2">{t('speech.models.size', { vars: { mb: model.download_mb, disk: model.disk_mb } })}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('speech.models.memory', { vars: { ram: model.ram_mb, gpu: model.gpu_mb } })}
          </Typography>
          {model.downloading ? (
            <Stack spacing={0.5}>
              <Typography variant="body2">{t('speech.models.downloading', { vars: { done: model.disk_mb, total: model.download_mb } })}</Typography>
              <LinearProgress variant="determinate" value={Math.min(100, (model.disk_mb * 100) / model.download_mb)} aria-label={model.name} />
            </Stack>
          ) : null}
          {model.error ? <Alert severity="error">{model.error}</Alert> : null}
        </Stack>
      </CardContent>
      <CardActions sx={{ flexWrap: 'wrap' }}>
        {model.installed || model.downloading ? null : (
          <DuncitButton size="small" disabled={busy} loading={pending === `d:${model.name}`} onClick={() => onDownload(model)}>
            {t('speech.models.download')}
          </DuncitButton>
        )}
        {model.installed && !model.active ? (
          <>
            <DuncitButton size="small" disabled={busy} loading={pending === `a:${model.name}`} onClick={() => onActivate(model)}>
              {t('speech.models.activate')}
            </DuncitButton>
            <DuncitButton size="small" color="error" variant="text" disabled={busy} loading={pending === `r:${model.name}`} onClick={() => onRemove(model)}>
              {t('speech.models.remove')}
            </DuncitButton>
          </>
        ) : null}
        {model.installed ? (
          <DuncitButton size="small" variant="text" disabled={busy} loading={pending === `b:${model.name}`} onClick={() => onBenchmark(model)}>
            {t('speech.models.benchmark')}
          </DuncitButton>
        ) : null}
      </CardActions>
    </Card>
  );
}

/** Tech › Speech Intelligence › Model Management. */
export default function SpeechModelsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const { data, loading, error, refetch } = useQuery(WHISPER_MODELS, { fetchPolicy: 'cache-and-network', pollInterval: POLL_MS });
  const [download] = useMutation(DOWNLOAD_MODEL);
  const [activate] = useMutation(ACTIVATE_MODEL);
  const [remove] = useMutation(REMOVE_MODEL);
  const [benchmark] = useMutation(BENCHMARK_MODEL);
  const { run, pending } = useAction();
  const models = data?.whisperModels;

  const act = async (id: string, work: () => Promise<unknown>, done: string) => {
    await run(id, work, done);
    await refetch();
  };
  const onDownload = ({ name }: ModelView) => act(`d:${name}`, () => download({ variables: { name } }), t('speech.models.downloadStarted', { vars: { name } }));
  const onActivate = async ({ name }: ModelView) => {
    const ok = await confirm({ title: t('speech.models.activateTitle', { vars: { name } }), message: t('speech.models.activateMessage'), confirmLabel: t('speech.models.activate') });
    if (ok) await act(`a:${name}`, () => activate({ variables: { name } }), t('speech.models.activated', { vars: { name } }));
  };
  const onRemove = async ({ name }: ModelView) => {
    const ok = await confirm({ title: t('speech.models.removeTitle', { vars: { name } }), message: t('speech.models.removeMessage'), confirmLabel: t('speech.models.remove'), destructive: true });
    if (ok) await act(`r:${name}`, () => remove({ variables: { name } }), t('speech.models.removed', { vars: { name } }));
  };
  /** Reads the latest Studio recording, the only file this page knows is the person's own. */
  const onBenchmark = ({ name }: ModelView) =>
    run(
      `b:${name}`,
      async () => {
        const query = { page: 1, page_size: 1, filters: [{ field: 'integration', op: 'eq', value: 'speech_studio' }] };
        const found = await client.query<{ listTranscriptionJobs: { rows: JobRow[] } }>({ query: SPEECH_JOBS, variables: { query }, fetchPolicy: 'network-only' });
        const latest = found.data?.listTranscriptionJobs.rows.at(0);
        if (!latest) {
          notifyError(t('speech.models.benchmarkNone'));
          return;
        }
        const result = (await benchmark({ variables: { name, file_id: latest.source_id } })).data?.benchmarkWhisperModel;
        if (result) {
          const vars = { name: result.model, seconds: Math.round(result.run_ms / 100) / 10, audio: Math.round(result.audio_ms / 1000), factor: result.real_time_factor, memory: result.memory_mb };
          notifySuccess(t('speech.models.benchmarkResult', { vars }));
        }
      },
      ''
    );

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.models.title')} subtitle={t('speech.models.subtitle')} />
      <QueryGuard loading={loading && !models} error={models ? undefined : error} errorText={parseApiError(error)}>
        <Grid container spacing={2}>
          {(models ?? []).map((model) => (
            <Grid key={model.name} size={{ xs: 12, sm: 6, lg: 4 }}>
              <ModelCard model={model} pending={pending} onDownload={onDownload} onActivate={onActivate} onRemove={onRemove} onBenchmark={onBenchmark} />
            </Grid>
          ))}
        </Grid>
      </QueryGuard>
    </Stack>
  );
}
