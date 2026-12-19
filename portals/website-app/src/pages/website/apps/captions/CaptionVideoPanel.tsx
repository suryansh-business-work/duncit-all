import { useMutation } from '@apollo/client/react';
import { Paper, Stack } from '@mui/material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { QueryGuard } from '@duncit/ui';
import { CAPTION_LANGUAGES, parseApiError, type CaptionLanguage } from '@duncit/utils';
import { REGENERATE_VIDEO_CAPTIONS, VIDEO_CAPTIONS, type CaptionOwner } from '../queries';
import CaptionTrackEditor from './CaptionTrackEditor';
import { useCaptionTracks, useLanguageLabel } from './useCaptionTracks';

const ID_PREFIX = 'website-app-captions';

/** One video's subtitles: a tab per language, and remaking both from the video after a yes. */
export default function CaptionVideoPanel({ owner }: Readonly<{ owner: CaptionOwner }>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const languageLabel = useLanguageLabel();
  const { tracks, loading, error } = useCaptionTracks(owner);
  const variables = { owner_kind: owner.kind, owner_id: owner.id };
  const [regenerate, { loading: regenerating }] = useMutation(REGENERATE_VIDEO_CAPTIONS, {
    refetchQueries: [{ query: VIDEO_CAPTIONS, variables }],
    awaitRefetchQueries: true,
  });
  const tabs = useTabParam<CaptionLanguage>({
    items: tracks.map(({ language }) => ({ value: language, label: languageLabel(language) })),
    fallback: 'en',
    param: 'lang',
  });
  // The tracks come in CAPTION_LANGUAGES order, one per language.
  const slot = tracks[CAPTION_LANGUAGES.indexOf(tabs.value)];

  const remake = async () => {
    const yes = await confirm({
      title: t('websiteApp.apps.captions.regenerateTitle'),
      message: t('websiteApp.apps.captions.regenerateBody'),
      confirmLabel: t('websiteApp.apps.captions.regenerate'),
    });
    if (!yes) return;
    await regenerate({ variables }).then(
      () => notifySuccess(t('websiteApp.apps.captions.regenerated')),
      (error_: unknown) => notifyError(parseApiError(error_, t('websiteApp.apps.captions.regenerateFailed'))),
    );
  };

  return (
    <QueryGuard loading={loading} error={error} errorText={t('websiteApp.apps.captions.loadFailed')}>
      {() => (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
              <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t('websiteApp.apps.tabCaptions')} />
              <DuncitButton variant="outlined" size="small" startIcon={<AutorenewIcon />} loading={regenerating} onClick={remake}>
                {t('websiteApp.apps.captions.regenerate')}
              </DuncitButton>
            </Stack>
            <div {...tabPanelProps(ID_PREFIX, slot.language)}>
              <CaptionTrackEditor key={`${slot.language}-${slot.track?.updated_at ?? 'none'}`} owner={owner} slot={slot} />
            </div>
          </Stack>
        </Paper>
      )}
    </QueryGuard>
  );
}
