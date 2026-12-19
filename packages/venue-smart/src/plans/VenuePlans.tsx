import { useState } from 'react';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { venuePlanChoice, type VenuePlanChoice, type VenuePlanKey, type VenuePlanOffer } from '@duncit/utils';
import { usePlanCopy } from './copy';
import PlanCards from './PlanCards';
import PlanCheckoutDialog from './PlanCheckoutDialog';
import PlanFeatureList from './PlanFeatureList';
import PlanPayments from './PlanPayments';
import PlanState from './PlanState';
import PlanStatusCard from './PlanStatusCard';
import PosLinkCard from './PosLinkCard';
import { usePlanCheckout } from './usePlanCheckout';
import type { PlanStatus } from './plans.documents';
import { useVenuePlan } from './useVenuePlan';

type PaidPlan = Exclude<VenuePlanKey, 'FREE'>;

export interface VenuePlansProps {
  /** The venue the host's picker chose. */
  venueId: string;
  /** Where the POS link opens: this very app's own address. */
  posOrigin: string;
  logger: LevelFns;
}

/** The words of a card's button; a plan below the venue's has none. */
const BUTTON: Record<Exclude<VenuePlanChoice, 'INCLUDED'>, string> = {
  CURRENT: 'current',
  RENEW: 'renew',
  UPGRADE: 'upgrade',
  BUY: 'buy',
  COMING_SOON: 'comingSoon',
};
const PAYABLE: ReadonlySet<VenuePlanChoice> = new Set(['BUY', 'UPGRADE', 'RENEW']);

interface PlanActionProps {
  offer: VenuePlanOffer;
  held: PlanStatus;
  busy: boolean;
  onPick: (plan: PaidPlan) => void;
}

/** The button under one plan: what the venue can do about it now. */
function PlanAction({ offer, held, busy, onPick }: Readonly<PlanActionProps>) {
  const { t } = usePlanCopy();
  const choice = venuePlanChoice(offer, held);
  if (choice === 'INCLUDED') return null;
  const name = t(`venuePlans.plans.${offer.plan}.name`);
  return (
    <DuncitButton
      variant={choice === 'CURRENT' ? 'outlined' : 'contained'}
      disabled={busy || !PAYABLE.has(choice)}
      onClick={() => onPick(offer.plan as PaidPlan)}
      data-testid={`plan-action-${offer.plan}`}
    >
      {t(`venuePlans.actions.${BUTTON[choice]}`, { vars: { plan: name } })}
    </DuncitButton>
  );
}

/**
 * A venue owner's Plans page: the plan the venue is on, the four plans with a
 * way to pay for the next one, the POS link, the payments and every feature in
 * plain words. The Partners console and mWeb mount the same page.
 */
export default function VenuePlans({ venueId, posOrigin, logger }: Readonly<VenuePlansProps>) {
  const view = useVenuePlan(venueId);
  const { status } = view;
  const reload = () => fireAndForget(view.refetch(), logger, 'venue-plan', 'reload');
  const [paying, setPaying] = useState<PaidPlan | null>(null);
  const checkout = usePlanCheckout({
    venueId,
    logger,
    onSheet: () => setPaying(null),
    onSettled: reload,
  });

  return (
    <PlanState loading={view.loading} error={view.error} failedKey="venuePlans.status.loadFailed" onRetry={reload} testId="venue-plans">
      {status ? (
        <Stack spacing={2.5} data-testid="venue-plans">
          <PlanStatusCard status={status} />
          <PlanCards
            offers={view.offers}
            current={status.plan}
            renderAction={(offer) => <PlanAction offer={offer} held={status} busy={checkout.busy} onPick={setPaying} />}
          />
          <PosLinkCard venueId={venueId} origin={posOrigin} features={status.features} />
          <PlanPayments payments={view.payments} />
          <PlanFeatureList offers={view.offers} />
        </Stack>
      ) : null}
      {paying ? (
        <PlanCheckoutDialog
          venueId={venueId}
          plan={paying}
          busy={checkout.busy}
          logger={logger}
          onPay={() => fireAndForget(checkout.pay(paying), logger, 'venue-plan', 'pay')}
          onClose={() => setPaying(null)}
        />
      ) : null}
    </PlanState>
  );
}
