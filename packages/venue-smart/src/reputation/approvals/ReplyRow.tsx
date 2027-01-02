import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircleOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { onPhone } from '../../common/phone';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { APPROVE_REPLY, REJECT_REPLY, type ReviewReply } from '../reputation.documents';
import { VENUE_ONLY } from '../reputation.rules';

/** A decision moves the reply out of its list and changes its review's "waiting for approval". */
const DECIDED_REFRESH = ['VenueReputationReplies', 'VenueReputationGoogleReviews'];

/** One reply: its words, whether AI drafted it and where it stands; one waiting for approval can be posted (after a confirmation) or discarded. */
export default function ReplyRow({ venueId, reply }: Readonly<{ venueId: string; reply: ReviewReply }>) {
  const { t } = useReputationCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const confirm = useConfirm();
  const [approve] = useMutation(APPROVE_REPLY, { refetchQueries: DECIDED_REFRESH });
  const [reject] = useMutation(REJECT_REPLY, { refetchQueries: DECIDED_REFRESH });
  const approving = useSmartAction(t, 'venueReputation.common.failed', 'reputation.approve', VENUE_ONLY);
  const rejecting = useSmartAction(t, 'venueReputation.common.failed', 'reputation.reject');
  const busy = approving.busy || rejecting.busy;
  const variables = { venue_id: venueId, reply_id: reply.id };
  const askApprove = async () => {
    const ok = await confirm({
      title: t('venueReputation.approvals.approveTitle'),
      message: t('venueReputation.approvals.approveText'),
      confirmLabel: t('venueReputation.approvals.approve'),
      cancelLabel: t('venueReputation.common.cancel'),
    });
    if (ok && (await approving.run(() => approve({ variables })))) notifySuccess(t('venueReputation.approvals.approved'));
  };
  const discard = async () => {
    if (await rejecting.run(() => reject({ variables }))) notifySuccess(t('venueReputation.approvals.rejected'));
  };
  const error = approving.error || rejecting.error;
  return (
    <Card variant="outlined" data-testid="reputation-reply">
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
            <Chip size="small" label={t(`venueReputation.approvals.status.${reply.status}`)} color={reply.status === 'PUBLISHED' ? 'success' : 'default'} />
            {reply.ai_drafted ? <Chip size="small" variant="outlined" label={t('venueReputation.approvals.aiDrafted')} /> : null}
            {reply.created_at ? (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {formatDateTime(reply.created_at)}
              </Typography>
            ) : null}
          </Stack>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
            {reply.text}
          </Typography>
          {reply.publish_error ? (
            <Alert severity="warning" data-testid="reputation-reply-publish-error">
              {t('venueReputation.approvals.publishError', { vars: { error: reply.publish_error } })}
            </Alert>
          ) : null}
          {reply.status === 'PENDING_APPROVAL' ? (
            <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, onPhone({ flexDirection: 'column' })]}>
              <DuncitButton size="small" variant="contained" startIcon={<CheckIcon />} disabled={busy} onClick={askApprove} data-testid="reputation-reply-approve">
                {t('venueReputation.approvals.approve')}
              </DuncitButton>
              <DuncitButton size="small" variant="outlined" color="inherit" startIcon={<CloseIcon />} disabled={busy} onClick={discard} data-testid="reputation-reply-reject">
                {t('venueReputation.approvals.reject')}
              </DuncitButton>
            </Stack>
          ) : null}
          {error ? (
            <Alert severity="error" role="alert" data-testid="reputation-reply-error">
              {error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
