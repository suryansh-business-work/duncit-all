import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, FormControlLabel, Link, Stack, Switch, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { CopyButton, SectionCard } from '@duncit/ui';
import { VideoShareForm, shareValuesOf, type VideoShareFormValues } from '../../../forms/video-share';
import { DELETE_VIDEO_SHARE, SET_VIDEO_SHARE_VISIBILITY, UPDATE_VIDEO_SHARE, type VideoShare } from '../queries';
import { useVideoAction } from '../useVideoAction';
import InsightsPanel from './InsightsPanel';

const REFRESH = ['MarketingVideoShares'];

function CopyLine({ label, url, copy }: Readonly<{ label: string; url: string; copy: string }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {label}:{' '}
        <Link href={url} target="_blank" rel="noreferrer">
          {url}
        </Link>
      </Typography>
      <CopyButton text={url} label={copy} doneMessage={t('marketing.videoGen.copied')} failedMessage={t('marketing.videoGen.copyFailed')} />
    </Stack>
  );
}

/** One shared version: who can open it, its links, what its page says, and how it is watched. */
export default function ShareCard({ share }: Readonly<{ share: VideoShare }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const visibility = useVideoAction<{ setVideoGenShareVisibility: VideoShare }>(SET_VIDEO_SHARE_VISIBILITY);
  const update = useVideoAction(UPDATE_VIDEO_SHARE, { done: t('marketing.videoGen.final.saved') });
  const remove = useVideoAction(DELETE_VIDEO_SHARE, { done: t('marketing.videoGen.final.removed'), refetch: REFRESH });
  const isPublic = share.visibility === 'PUBLIC';

  const setPublic = async (wanted: boolean) => {
    const result = await visibility.run({ id: share.id, visibility: wanted ? 'PUBLIC' : 'PRIVATE' });
    if (!result) return;
    const after = result.setVideoGenShareVisibility;
    if (after.awaiting_approval) notifySuccess(t('marketing.videoGen.final.asked'));
    else notifySuccess(after.visibility === 'PUBLIC' ? t('marketing.videoGen.final.nowPublic') : t('marketing.videoGen.final.nowPrivate'));
  };
  const save = async (input: VideoShareFormValues) => {
    if (await update.run({ id: share.id, input })) setEditing(false);
  };
  const destroy = async () => {
    const ok = await confirm({
      title: t('marketing.videoGen.final.removeTitle'),
      message: t('marketing.videoGen.final.removeMessage'),
      confirmLabel: t('marketing.videoGen.final.remove'),
      destructive: true,
    });
    if (ok) await remove.run({ id: share.id });
  };

  return (
    <SectionCard title={share.title} subtitle={share.description}>
      <Stack spacing={1.5} data-testid={`video-share-${share.id}`}>
        <FormControlLabel
          control={
            <Switch
              checked={isPublic || share.awaiting_approval}
              disabled={visibility.busy}
              onChange={(event) => setPublic(event.target.checked)}
              slotProps={{ input: { 'aria-label': t('marketing.videoGen.final.visibility') } }}
            />
          }
          label={t('marketing.videoGen.final.visibility')}
        />
        {share.awaiting_approval && <Alert severity="info">{t('marketing.videoGen.final.awaiting')}</Alert>}
        {isPublic && <CopyLine label={t('marketing.videoGen.final.watchLink')} url={share.watch_url} copy={t('marketing.videoGen.final.copyWatch')} />}
        {isPublic && share.short_url && <CopyLine label={t('marketing.videoGen.final.shortLink')} url={share.short_url} copy={t('marketing.videoGen.final.copyShort')} />}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {share.download_url && (
            <DuncitButton component="a" href={share.download_url} download>
              {t('marketing.videoGen.final.download')}
            </DuncitButton>
          )}
          <DuncitButton onClick={() => setEditing(true)} data-testid={`video-share-edit-${share.id}`}>
            {t('marketing.videoGen.final.edit')}
          </DuncitButton>
          {share.short_link_id && (
            <DuncitButton component={RouterLink} to={`/short-links/${share.short_link_id}`}>
              {t('marketing.videoGen.final.linkStats')}
            </DuncitButton>
          )}
          <DuncitButton color="error" variant="text" loading={remove.busy} onClick={destroy} data-testid={`video-share-remove-${share.id}`}>
            {t('marketing.videoGen.final.remove')}
          </DuncitButton>
        </Stack>
        <InsightsPanel insights={share.insights} />
      </Stack>
      <VideoShareForm open={editing} initialValues={shareValuesOf(share)} submitting={update.busy} onClose={() => setEditing(false)} onSubmit={save} />
    </SectionCard>
  );
}
