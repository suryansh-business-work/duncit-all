import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Chip, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { SAVE_VIDEO_CAPTIONS, VIDEO_CAPTIONS, type CaptionOwner } from '../queries';
import CaptionStatusChip from './CaptionStatusChip';
import { CaptionCuesForm, type CaptionCuesFormValues } from './caption-cues-form';
import type { CaptionTrackSlot } from './useCaptionTracks';

const SOURCE_KEYS = { AUTO: 'websiteApp.apps.captions.sourceAUTO', EDITED: 'websiteApp.apps.captions.sourceEDITED' } as const;

interface Props {
  owner: CaptionOwner;
  slot: CaptionTrackSlot;
}

/** One language of one video: where its track stands, and its lines to edit and save. */
export default function CaptionTrackEditor({ owner, slot }: Readonly<Props>) {
  const { t } = useTranslation();
  const { language, track } = slot;
  const [save, { loading: saving }] = useMutation(SAVE_VIDEO_CAPTIONS, {
    refetchQueries: [{ query: VIDEO_CAPTIONS, variables: { owner_kind: owner.kind, owner_id: owner.id } }],
    awaitRefetchQueries: true,
  });
  const [saveError, setSaveError] = useState<string | null>(null);

  const submit = async ({ cues }: CaptionCuesFormValues) => {
    setSaveError(null);
    try {
      await save({ variables: { owner_kind: owner.kind, owner_id: owner.id, language, cues } });
      notifySuccess(t('websiteApp.apps.captions.saved'));
    } catch (failure) {
      setSaveError(parseApiError(failure, t('websiteApp.apps.captions.saveFailed')));
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <CaptionStatusChip track={track} />
        {track && <Chip size="small" variant="outlined" label={t(SOURCE_KEYS[track.source])} />}
      </Stack>
      {track?.status === 'FAILED' && track.error && (
        <Alert severity="error">{t('websiteApp.apps.captions.failedReason', { vars: { error: track.error } })}</Alert>
      )}
      <CaptionCuesForm
        initialCues={track?.cues ?? []}
        videoUrl={owner.video_url}
        fileName={`${owner.id}-${language}`}
        submitting={saving}
        errorMessage={saveError}
        onSubmit={submit}
      />
    </Stack>
  );
}
