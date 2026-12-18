import { useId } from 'react';
import { useQuery } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import type { VenuePlanKey } from '@duncit/utils';
import { usePlanCopy } from './copy';
import PlanBill, { billRupees } from './PlanBill';
import PlanState from './PlanState';
import { VENUE_PLAN_QUOTE } from './plans.documents';

interface Props {
  venueId: string;
  plan: Exclude<VenuePlanKey, 'FREE'>;
  busy: boolean;
  logger: LevelFns;
  onPay: () => void;
  onClose: () => void;
}

/** The bill before paying: the year's price, the credit of an upgrade and GST, all worked out by the server. */
export default function PlanCheckoutDialog({ venueId, plan, busy, logger, onPay, onClose }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const titleId = useId();
  const { data, error, refetch } = useQuery(VENUE_PLAN_QUOTE, { variables: { input: { venue_id: venueId, plan } }, fetchPolicy: 'network-only' });
  const quote = data?.venuePlanQuote;
  const label = quote ? t('venuePlans.checkout.pay', { vars: { amount: billRupees(quote.total_paise) } }) : t('venuePlans.checkout.total');
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby={titleId} data-testid="plan-checkout">
      <DialogTitle id={titleId}>{t('venuePlans.checkout.title', { vars: { plan: t(`venuePlans.plans.${plan}.name`) } })}</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>{t(quote?.move === 'RENEW' ? 'venuePlans.checkout.introRenew' : 'venuePlans.checkout.intro')}</DialogContentText>
        <PlanState
          loading={!quote}
          error={quote ? undefined : error}
          failedKey="venuePlans.status.loadFailed"
          onRetry={() => fireAndForget(refetch(), logger, 'venue-plan', 'quote')}
          testId="plan-bill"
        >
          {quote ? <PlanBill quote={quote} /> : null}
        </PlanState>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={busy}>
          {t('venuePlans.actions.cancel')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onPay} disabled={busy || !quote} data-testid="plan-pay">
          {busy ? t('venuePlans.checkout.opening') : label}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
