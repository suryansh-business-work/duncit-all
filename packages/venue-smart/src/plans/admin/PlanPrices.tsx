import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { parseApiError, resolveVenuePlans, type VenuePlanOffer } from '@duncit/utils';
import { usePlanCopy } from '../copy';
import PlanCards from '../PlanCards';
import PlanState from '../PlanState';
import { UPDATE_VENUE_PLAN_PRICE, VENUE_PLAN_LIST } from '../plans.documents';
import { PlanPriceForm, type PlanPriceValues } from './forms/plan-price';
import type { PaidPlan } from './paidPlans';

interface Props {
  /** National prices have one owner: a Super Admin. */
  canEdit: boolean;
  logger: LevelFns;
}

/** The plans as the website sells them, with their prices to change for a Super Admin. */
export default function PlanPrices({ canEdit, logger }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const titleId = useId();
  const { data, error, refetch } = useQuery(VENUE_PLAN_LIST, { fetchPolicy: 'cache-and-network' });
  const [update] = useMutation(UPDATE_VENUE_PLAN_PRICE);
  const [editing, setEditing] = useState<VenuePlanOffer | null>(null);
  const reload = () => fireAndForget(refetch(), logger, 'venue-plan', 'prices');

  const save = async (offer: VenuePlanOffer, values: PlanPriceValues) => {
    try {
      await update({ variables: { input: { plan: offer.plan as PaidPlan, annual_price_paise: Number(values.price) * 100 } } });
      notifySuccess(t('venuePlans.console.priceSaved'));
      setEditing(null);
      reload();
    } catch (error_) {
      notifyError(parseApiError(error_, t('venuePlans.console.saveFailed')));
      logger.error('venue-plan', 'price', { error: error_ });
    }
  };

  return (
    <PlanState loading={!data} error={data ? undefined : error} failedKey="venuePlans.status.loadFailed" onRetry={reload} testId="plan-prices">
      <Stack spacing={1.5} data-testid="plan-prices">
        <div>
          <Typography variant="h6" component="h2">
            {t('venuePlans.console.pricesHeading')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('venuePlans.console.pricesHint')}
          </Typography>
        </div>
        <PlanCards
          offers={resolveVenuePlans(data?.venuePlans)}
          renderAction={(offer) =>
            canEdit && offer.plan !== 'FREE' ? (
              <DuncitButton variant="outlined" onClick={() => setEditing(offer)} data-testid={`plan-price-${offer.plan}`}>
                {t('venuePlans.console.editPrice')}
              </DuncitButton>
            ) : null
          }
        />
      </Stack>
      {editing ? (
        <Dialog open onClose={() => setEditing(null)} fullWidth maxWidth="xs" aria-labelledby={titleId}>
          <DialogTitle id={titleId}>{t('venuePlans.console.priceTitle', { vars: { plan: t(`venuePlans.plans.${editing.plan}.name`) } })}</DialogTitle>
          <DialogContent dividers>
            <PlanPriceForm pricePaise={editing.annual_price_paise} onSubmit={(values) => save(editing, values)} onCancel={() => setEditing(null)} />
          </DialogContent>
        </Dialog>
      ) : null}
    </PlanState>
  );
}
