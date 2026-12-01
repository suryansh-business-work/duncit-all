import { Chip, Link, List, ListItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { gigabytes } from '../copy';
import { CALIBRATE_VIDEO, type VideoModel } from '../queries';
import { useVideoAction } from '../useVideoAction';

type ChipColor = 'default' | 'success' | 'warning' | 'primary';

/** The chips that say how a model stands on this computer. */
function chipsOf(model: VideoModel, t: Translate): { label: string; color: ChipColor }[] {
  if (!model.enabled) return [{ label: t('marketing.videoGen.models.off'), color: 'default' }];
  if (!model.fits) return [{ label: t('marketing.videoGen.models.tooBig', { vars: { gb: gigabytes(model.min_vram_mb) } }), color: 'default' }];
  return [
    ...(model.recommended ? [{ label: t('marketing.videoGen.models.recommended'), color: 'primary' as const }] : []),
    model.installed
      ? { label: t('marketing.videoGen.models.installed'), color: 'success' as const }
      : { label: t('marketing.videoGen.models.missing'), color: 'warning' as const },
  ];
}

/** The files a model still needs, each with where to get it and where to put it. */
function MissingFiles({ model }: Readonly<{ model: VideoModel }>) {
  const { t } = useTranslation();
  const missing = model.files.filter((file) => !file.installed);
  return (
    <>
      <List dense aria-label={t('marketing.videoGen.models.files', { vars: { name: model.label } })}>
        {missing.map((file) => (
          <ListItem key={`${file.folder}/${file.name}`} sx={{ px: 0, gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {t('marketing.videoGen.models.fileIn', { vars: { name: file.name, folder: file.folder } })}
            </Typography>
            {file.url && (
              <Link href={file.url} target="_blank" rel="noreferrer">
                {t('marketing.videoGen.models.get')}
              </Link>
            )}
          </ListItem>
        ))}
      </List>
      {model.custom_nodes && model.missing_nodes.length > 0 && (
        <Typography variant="body2">{t('marketing.videoGen.models.nodes', { vars: { pack: model.custom_nodes } })}</Typography>
      )}
    </>
  );
}

function ModelRow({ model, ready }: Readonly<{ model: VideoModel; ready: boolean }>) {
  const { t } = useTranslation();
  const { run, busy } = useVideoAction(CALIBRATE_VIDEO, { done: t('marketing.videoGen.models.testStarted') });
  const usable = model.enabled && model.fits;
  return (
    <ListItem divider sx={{ px: 0, flexDirection: 'column', alignItems: 'stretch', gap: 0.5 }} data-testid={`video-model-${model.key}`}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" component="h3">
          {model.label}
        </Typography>
        {chipsOf(model, t).map((chip) => (
          <Chip key={chip.label} size="small" color={chip.color} label={chip.label} />
        ))}
        {model.audio && <Chip size="small" variant="outlined" label={t('marketing.videoGen.models.sound')} />}
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {model.notes}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.videoGen.models.download', { vars: { gb: model.download_gb, seconds: (model.max_clip_ms / 1000).toFixed(1) } })}
        {' · '}
        <Link href={model.licence_url} target="_blank" rel="noreferrer">
          {t('marketing.videoGen.models.licence')}
        </Link>
        {`: ${model.licence}`}
      </Typography>
      {usable && !model.installed && <MissingFiles model={model} />}
      {usable && model.installed && ready && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <DuncitButton size="small" loading={busy} onClick={() => run({ profile_key: model.key })} data-testid={`video-calibrate-${model.key}`}>
            {t('marketing.videoGen.models.test')}
          </DuncitButton>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.videoGen.models.testHint')}
          </Typography>
        </Stack>
      )}
    </ListItem>
  );
}

/** Every model, as it stands on the paired computer. */
export default function ModelList({ models, ready }: Readonly<{ models: readonly VideoModel[]; ready: boolean }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.videoGen.models.title')} subtitle={t('marketing.videoGen.models.subtitle')}>
      <List disablePadding>
        {models.map((model) => (
          <ModelRow key={model.key} model={model} ready={ready} />
        ))}
      </List>
    </SectionCard>
  );
}
