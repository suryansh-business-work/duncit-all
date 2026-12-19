import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { parseApiError } from '@duncit/utils';
import { usePlanCopy } from '../copy';
import PlanBill from '../PlanBill';
import PlanState from '../PlanState';
import { RECORD_VENUE_PLAN_PAYMENT, VENUE_PLAN_QUOTE } from '../plans.documents';
import { PlanPaymentForm, type PlanPaymentValues } from './forms/plan-payment';
import type { PaidPlan } from './paidPlans';
import PlanPicker from './PlanPicker';

interface Props {
  venueId: string;
  /** The plans this venue can move to, the likely one first in `initial`. */
  plans: readonly PaidPlan[];
  initial: PaidPlan;
  logger: LevelFns;
  onClose: () => void;
  onRecorded: () => void;
}

/** A platform admin records money that reached Duncit by bank, UPI, cash or cheque. Saving starts the plan. */
export default function RecordPaymentDialog({ venueId, plans, initial, logger, onClose, onRecorded }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const titleId = useId();
  const [plan, setPlan] = useState(initial);
  const { data, error, refetch } = useQuery(VENUE_PLAN_QUOTE, { variables: { input: { venue_id: venueId, plan } }, fetchPolicy: 'network-only' });
  const [record] = useMutation(RECORD_VENUE_PLAN_PAYMENT);
  const quote = data?.venuePlanQuote;

  const save = async (values: PlanPaymentValues, amount_paise: number) => {
    try {
      await record({
        variables: {
          input: { venue_id: venueId, plan, method: values.method, amount_paise, reference: values.reference, note: values.note },
        },
      });
      notifySuccess(t('venuePlans.console.recorded'));
      onRecorded();
    } catch (error_) {
      notifyError(parseApiError(error_, t('venuePlans.console.saveFailed')));
      logger.error('venue-plan', 'record', { error: error_ });
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="plan-record">
      <DialogTitle id={titleId}>{t('venuePlans.console.recordTitle')}</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>{t('venuePlans.console.recordIntro')}</DialogContentText>
        <Stack spacing={2}>
          <PlanPicker plans={plans} value={plan} onChange={setPlan} />
          <PlanState
            loading={!quote}
            error={quote ? undefined : error}
            failedKey="venuePlans.status.loadFailed"
            onRetry={() => fireAndForget(refetch(), logger, 'venue-plan', 'quote')}
            testId="plan-record-bill"
          >
            {quote ? (
              <>
                <PlanBill quote={quote} />
                <PlanPaymentForm key={plan} totalPaise={quote.total_paise} onSubmit={(values) => save(values, quote.total_paise)} onCancel={onClose} />
              </>
            ) : null}
          </PlanState>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
