import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { VENUE_SMART_FLAGS, venuePosTaxText } from '@duncit/utils';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { useSmartFlags } from '../common/flags';
import { useIsPhone } from '../common/phone';
import LoadState from '../pos/shared/LoadState';
import { useToolTab, type ToolTabControl } from '../pos/shared/useToolTab';
import { useReread } from '../common/host';
import ActivityTab from './activity/ActivityTab';
import RegistersTab from './registers/RegistersTab';
import { POS_CURRENCY } from './settings.documents';
import ShiftsTab from './shifts/ShiftsTab';
import StaffTab from './staff/StaffTab';
import TodayTab from './today/TodayTab';

type SettingsTab = 'staff' | 'registers' | 'tax' | 'shifts' | 'today' | 'activity';

const TAB_PREFIX = 'pos-settings';

/**
 * The counter's set-up for one venue: its people and their PINs, its registers
 * and tax, its shifts, — with reports on — today's sales, and who did what. At
 * phone width the tabs are the app's: Tills, Staff, Tax on bills, then the rest.
 */
export default function PosSettings({ venueId, tab }: Readonly<{ venueId: string; tab?: ToolTabControl }>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { isOn } = useSmartFlags();
  const reports = isOn(VENUE_SMART_FLAGS.REPORTS);
  const phone = useIsPhone();
  const items = useMemo(() => {
    const tab = (value: SettingsTab, key: string) => ({ value, label: t(key), testId: `pos-settings-tab-${value}` });
    const setup = phone
      ? [tab('registers', 'venueSmartPos.register.heading'), tab('staff', 'venueSmartPos.staff.heading'), tab('tax', 'venueSmartPos.tax.title')]
      : [tab('staff', 'venueSmartWebPos.settings.staffTab'), tab('registers', 'venueSmartWebPos.settings.registersTab')];
    const all = [...setup, tab('shifts', 'venueSmartWebPos.settings.shiftsTab')];
    if (reports) all.push(tab('today', 'venueSmartWebPos.settings.todayTab'));
    all.push(tab('activity', 'venueSmartPos.settings.activity'));
    return all;
  }, [t, reports, phone]);
  const tabs = useToolTab<SettingsTab>({ items, fallback: phone ? 'registers' : 'staff', control: tab });
  const { data, error, refetch } = useQuery(POS_CURRENCY, { variables: { venue_id: venueId } });
  const rules = data?.venuePosMenu;
  const symbol = rules?.currency_symbol;

  const money = (render: (currency: string) => ReactNode) =>
    symbol === undefined ? (
      <LoadState loading error={error} onRetry={reread(refetch, 'pos.settings.currency')} testId="pos-settings-currency">
        {null}
      </LoadState>
    ) : (
      render(symbol)
    );

  const taxNote = rules ? (
    <Stack spacing={0.5} data-testid="pos-settings-tax">
      <Typography variant="subtitle2" component="h2">
        {t('venueSmartPos.tax.title')}
      </Typography>
      <Typography variant="body2">{venuePosTaxText(t, rules.tax_mode, rules.gst_pct)}</Typography>
      <Typography variant="caption" color="text.secondary">
        {t('venueSmartPos.tax.hint')}
      </Typography>
    </Stack>
  ) : null;

  return (
    <Stack spacing={2} data-testid="pos-settings">
      <DuncitTabs {...tabs} items={items} idPrefix={TAB_PREFIX} aria-label={t('venueSmartWebPos.settings.tabsLabel')} searchable={false} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {tabs.value === 'staff' ? <StaffTab venueId={venueId} /> : null}
        {tabs.value === 'registers' ? (
          <Stack spacing={2}>
            <RegistersTab venueId={venueId} />
            {phone ? null : taxNote}
          </Stack>
        ) : null}
        {tabs.value === 'tax' ? taxNote : null}
        {tabs.value === 'shifts' ? money((currency) => <ShiftsTab venueId={venueId} symbol={currency} />) : null}
        {tabs.value === 'today' ? money((currency) => <TodayTab venueId={venueId} symbol={currency} />) : null}
        {tabs.value === 'activity' ? money((currency) => <ActivityTab venueId={venueId} symbol={currency} />) : null}
      </Box>
    </Stack>
  );
}
