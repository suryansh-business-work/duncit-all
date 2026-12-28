import { useState } from 'react';
import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { scheduleChangeAnswered, scheduleChangeCopy } from '@duncit/i18n';
import { ANSWER_SCHEDULE_CHANGE_SDL, MY_SCHEDULE_CHANGE_SDL, type PodScheduleChange } from '@duncit/utils';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from '../../pages/checkout-page/checkoutMath';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';
import { parseApiError } from '../../utils/parseApiError';
import ConfirmDialog from '../ConfirmDialog';

const MY_CHANGE = gql(MY_SCHEDULE_CHANGE_SDL);
const ANSWER = gql(ANSWER_SCHEDULE_CHANGE_SDL);

interface Props {
  podId: string;
  /** The booking may be gone now: the page reads itself again. */
  onAnswered: () => Promise<unknown>;
}

const refundOf = (change: PodScheduleChange) =>
  change.refund_amount > 0 ? formatMoney(change.currency_symbol, change.refund_amount) : '';

/** A pod the guest paid for moved: keep the spot, or give it up for a full refund. Twin of the app's card. */
export default function ScheduleChangeCard({ podId, onAnswered }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data } = useQuery<{ myPodScheduleChange: PodScheduleChange | null }>(MY_CHANGE, {
    variables: { podId },
    fetchPolicy: 'cache-and-network',
  });
  const [send, { loading }] = useMutation<{ answerPodScheduleChange: PodScheduleChange }>(ANSWER);
  const [answered, setAnswered] = useState<PodScheduleChange | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const change = data?.myPodScheduleChange;

  // A pod that moved again after the answer asks again.
  if (answered && (!change || change.id === answered.id)) {
    return (
      <Alert severity="success" data-testid="schedule-change-answered">
        {scheduleChangeAnswered(t, answered.decision, refundOf(answered))}
      </Alert>
    );
  }
  if (!change) return null;

  const copy = scheduleChangeCopy(t, {
    previousWhen: change.previous_date_time ? formatDateTime(change.previous_date_time) : '',
    previousVenue: change.previous_venue_name,
    newWhen: formatDateTime(change.new_date_time),
    newVenue: change.new_venue_name,
    refund: refundOf(change),
  });
  const answer = async (accept: boolean) => {
    setError('');
    try {
      const result = await send({ variables: { podId, changeId: change.id, accept } });
      setAnswered(result.data?.answerPodScheduleChange ?? null);
      onAnswered().catch(() => undefined);
    } catch (failure) {
      setError(parseApiError(failure));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Box component="section" aria-label={copy.title} data-testid="schedule-change" sx={{ ...SURFACE_SX, p: 2 }}>
      <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>
        {copy.title}
      </Typography>
      <Typography variant="body2">{copy.intro}</Typography>
      <Stack component="dl" spacing={0.75} sx={{ mt: 1.5, mb: 1.5 }}>
        {copy.plans.map((plan) => (
          <Box key={plan.key} data-testid={`schedule-change-${plan.key}`}>
            <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
              {plan.label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, wordBreak: 'break-word' }}>
              {plan.value}
            </Typography>
          </Box>
        ))}
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>
        {copy.silence}
      </Typography>
      {error && (
        <Alert severity="error" data-testid="schedule-change-error" sx={{ mb: 1.5 }}>
          {error}
        </Alert>
      )}
      <Stack spacing={1}>
        <DuncitButton
          variant="contained"
          fullWidth
          disabled={loading}
          onClick={() => answer(true)}
          data-testid="schedule-change-keep"
        >
          {copy.keep}
        </DuncitButton>
        <DuncitButton
          variant="outlined"
          color="error"
          fullWidth
          disabled={loading}
          onClick={() => setConfirming(true)}
          data-testid="schedule-change-leave"
        >
          {copy.leave}
        </DuncitButton>
      </Stack>
      <ConfirmDialog
        open={confirming}
        title={copy.confirmTitle}
        message={copy.confirmBody}
        confirmLabel={copy.confirmYes}
        cancelLabel={copy.confirmNo}
        destructive
        busy={loading}
        onConfirm={() => answer(false)}
        onClose={() => setConfirming(false)}
        testId="schedule-change-confirm"
      />
    </Box>
  );
}
