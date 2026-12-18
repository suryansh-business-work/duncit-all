import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { parseApiError, VENUE_PLAN_KEYS, venuePlanChoice, type VenuePlanKey } from '@duncit/utils';
import { usePlanCopy } from '../copy';
import { CHOOSE_VENUE_PLAN, type PlanStatus } from '../plans.documents';
import { PAID_PLANS } from './paidPlans';
import PlanPicker from './PlanPicker';
import RecordPaymentDialog from './RecordPaymentDialog';

interface Props {
  status: PlanStatus;
  /** Platform admins and the onboarding manager: the people the server lets record money. */
  canRecord: boolean;
  logger: LevelFns;
  onChanged: () => void;
}

/** Whether the money for the venue's plan is in. */
function PaymentChip({ status }: Readonly<{ status: PlanStatus }>) {
  const { t } = usePlanCopy();
  if (status.payment_pending) return <Chip color="warning" label={t('venuePlans.console.paymentPending')} data-testid="plan-payment-state" />;
  if (status.status === 'ACTIVE') return <Chip color="success" label={t('venuePlans.console.paymentReceived')} data-testid="plan-payment-state" />;
  return <Chip variant="outlined" label={t('venuePlans.console.paymentNone')} data-testid="plan-payment-state" />;
}

/** Staff pick the venue's plan, see whether its money is in, and record money that came outside Razorpay. */
export default function PlanPaymentCard({ status, canRecord, logger, onChanged }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const [picked, setPicked] = useState<VenuePlanKey>(status.requested_plan ?? status.plan);
  const [recording, setRecording] = useState(false);
  const [choose, { loading }] = useMutation(CHOOSE_VENUE_PLAN);
  // An admin may record a payment for a plan that is not sold online yet, so every plan counts as on sale here.
  const payable = PAID_PLANS.filter((plan) => ['BUY', 'UPGRADE', 'RENEW'].includes(venuePlanChoice({ plan, on_sale: true }, status)));
  const initial = payable.find((plan) => plan === status.requested_plan) ?? payable[0];

  const save = async () => {
    try {
      await choose({ variables: { input: { venue_id: status.venue_id, plan: picked } } });
      notifySuccess(t('venuePlans.console.chosen'));
      onChanged();
    } catch (error) {
      notifyError(parseApiError(error, t('venuePlans.console.saveFailed')));
      logger.error('venue-plan', 'choose', { error });
    }
  };

  return (
    <Card variant="outlined" data-testid="plan-payment-card">
      <CardContent>
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}>
          <Typography variant="h6" component="h2">
            {t('venuePlans.console.paymentHeading')}
          </Typography>
          <PaymentChip status={status} />
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <PlanPicker plans={VENUE_PLAN_KEYS} value={picked} onChange={setPicked} disabled={loading} />
          <DuncitButton variant="outlined" onClick={() => fireAndForget(save(), logger, 'venue-plan', 'choose')} disabled={loading} sx={{ flexShrink: 0 }} data-testid="plan-choose">
            {t('venuePlans.console.chooseSave')}
          </DuncitButton>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {t('venuePlans.console.chooseHint')}
        </Typography>
        {canRecord && initial ? (
          <DuncitButton variant="contained" onClick={() => setRecording(true)} sx={{ mt: 2 }} data-testid="plan-record-open">
            {t('venuePlans.console.record')}
          </DuncitButton>
        ) : null}
        {canRecord ? null : (
          <Typography variant="body2" sx={{ mt: 2 }}>
            {t('venuePlans.console.recordNotAllowed')}
          </Typography>
        )}
        {recording && initial ? (
          <RecordPaymentDialog
            venueId={status.venue_id}
            plans={payable}
            initial={initial}
            logger={logger}
            onClose={() => setRecording(false)}
            onRecorded={() => {
              setRecording(false);
              onChanged();
            }}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
