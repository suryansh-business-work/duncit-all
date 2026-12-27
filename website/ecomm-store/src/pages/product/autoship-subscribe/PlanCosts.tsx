import { useId } from 'react';
import { Box, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';

import { useStoreSettings } from '../../../app/providers/StoreSettingsProvider';
import { FactRow } from '../../../components/FactRow';
import type { StoreSubscriptionMode } from '../../../graphql/autoship';
import type { StoreSettings } from '../../../graphql/settings';
import { useMoney } from '../../../lib/money';
import { useStoreT } from '../../../i18n';

const WEEK_MS = 7 * 86_400_000;

interface PlanCostsProps {
  unitPrice: number;
  qty: number;
  weeks: number;
  mode: StoreSubscriptionMode;
}

/** What delivering these goods costs, in words: free past the store's line, about the usual fee, or up to the pincode. */
function deliveryText(goods: number, settings: StoreSettings, t: ReturnType<typeof useStoreT>['t'], money: (value: number) => string): string {
  if (settings.free_shipping_above > 0 && goods >= settings.free_shipping_above) return t('ecommStore.quote.free');
  if (settings.flat_shipping_fee > 0) return t('ecommStore.autoship.plan.deliveryAbout', { vars: { fee: money(settings.flat_shipping_fee) } });
  return t('ecommStore.autoship.plan.deliveryByPincode');
}

/** Before an Autoship starts: what each delivery costs, when the first one is, and how to stop it. */
export function PlanCosts({ unitPrice, qty, weeks, mode }: Readonly<PlanCostsProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const settings = useStoreSettings();
  const { now, formatDate } = useDateFormat();
  const titleId = useId();
  const automatic = mode === 'COD_AUTO';
  const goods = unitPrice * qty;
  const discount = Math.floor((goods * settings.autoship_discount_pct) / 100);
  // An automatic plan books its first order today; a reminder waits one full interval.
  const first = new Date(now().getTime() + (automatic ? 0 : weeks * WEEK_MS));
  const notice = automatic ? t('ecommStore.autoship.plan.noticeCod', { count: settings.autoship_reminder_days }) : t('ecommStore.autoship.plan.noticeRemind');
  return (
    <Box role="group" aria-labelledby={titleId} data-testid="autoship-plan-costs">
      <Typography id={titleId} variant="h4" component="h3" sx={{ pb: '12px' }}>
        {t('ecommStore.autoship.plan.title')}
      </Typography>
      <Box component="dl" aria-live="polite" sx={{ m: 0 }}>
        <FactRow name={t('ecommStore.autoship.plan.goods')} text={money(goods - discount)} />
        <FactRow name={t('ecommStore.autoship.plan.delivery')} text={deliveryText(goods, settings, t, money)} />
        {automatic && settings.cod_fee > 0 ? <FactRow name={t('ecommStore.autoship.plan.codFee')} text={money(settings.cod_fee)} /> : null}
        <FactRow name={t('ecommStore.autoship.plan.howOften')} text={t('ecommStore.autoship.everyWeeks', { count: weeks })} />
        <FactRow name={t(automatic ? 'ecommStore.autoship.plan.firstOrder' : 'ecommStore.autoship.plan.firstReminder')} text={formatDate(first)} />
      </Box>
      <Typography color="text.secondary">{[t('ecommStore.autoship.plan.priceNote'), notice, t('ecommStore.autoship.plan.stop')].join(' ')}</Typography>
    </Box>
  );
}
