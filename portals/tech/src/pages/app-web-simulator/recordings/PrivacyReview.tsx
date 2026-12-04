import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { SectionCard, StatusChip } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { labelOf } from '../shared/labels';
import { useSimulatorAccess } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import { ReviewFormBody } from '../studio/review';
import { PRIVACY_COLOR, PRIVACY_KEY } from './labels';
import { REVIEW_RECORDING, type RecordingDetail } from './queries';

interface Props {
  recording: RecordingDetail;
  onChanged: () => void;
}

/**
 * Somebody watched it and says whether it shows anything private. Nothing made from it is published before that,
 * so only a person who may publish decides it; anybody else sees the verdict.
 */
export default function PrivacyReview({ recording, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const { busy, run } = useSimulatorAction('SimulatorPrivacyReview');
  const [review] = useMutation(REVIEW_RECORDING);
  const decide = async (approve: boolean, note: string) => {
    const status = approve ? 'APPROVED' : 'REJECTED';
    const done = approve ? t('simulatorStudio.recordings.privacyDoneApproved') : t('simulatorStudio.recordings.privacyDoneRejected');
    const result = await run('review', () => review({ variables: { id: recording.id, input: { status, note } } }), done);
    if (result) onChanged();
  };
  return (
    <SectionCard
      title={t('simulatorStudio.recordings.privacy')}
      subtitle={t('simulatorStudio.recordings.privacyHint')}
      action={
        <StatusChip status={recording.privacy_status} colorMap={PRIVACY_COLOR} label={labelOf(PRIVACY_KEY, recording.privacy_status, t)} />
      }
    >
      <Stack spacing={1}>
        {recording.privacy_reviewed_at && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('simulatorStudio.recordings.privacyBy', {
              vars: { name: recording.privacy_reviewer_name, time: formatDateTime(recording.privacy_reviewed_at) },
            })}
          </Typography>
        )}
        {recording.privacy_note && <Typography variant="body2">{recording.privacy_note}</Typography>}
        {can('simulator.video.publish') && <ReviewFormBody key={recording.privacy_reviewed_at} busy={busy} onDecide={decide} />}
      </Stack>
    </SectionCard>
  );
}
