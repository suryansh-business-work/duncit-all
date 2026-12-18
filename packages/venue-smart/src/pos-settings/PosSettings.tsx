import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { VENUE_SMART_FLAGS, venuePosTaxText } from '@duncit/utils';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { useSmartFlags } from '../common/flags';
import LoadState from '../pos/shared/LoadState';
import { useToolTab, type ToolTabControl } from '../pos/shared/useToolTab';
import { useReread } from '../common/host';
import ActivityTab from './activity/ActivityTab';
import RegistersTab from './registers/RegistersTab';
import { POS_CURRENCY } from './settings.documents';
import ShiftsTab from './shifts/ShiftsTab';
import StaffTab from './staff/StaffTab';
import TodayTab from './today/TodayTab';

type SettingsTab = 'staff' | 'registers' | 'shifts' | 'today' | 'activity';

const TAB_PREFIX = 'pos-settings';

/** The counter's set-up for one venue: its people and their PINs, its registers and tax, its shifts, — with reports on — today's sales, and who did what. */
export default function PosSettings({ venueId, tab }: Readonly<{ venueId: string; tab?: ToolTabControl }>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const { isOn } = useSmartFlags();
  const reports = isOn(VENUE_SMART_FLAGS.REPORTS);
  const items = useMemo(() => {
    const tabs: { value: SettingsTab; label: string; testId: string }[] = [
      { value: 'staff', label: t('venueSmartWebPos.settings.staffTab'), testId: 'pos-settings-tab-staff' },
      { value: 'registers', label: t('venueSmartWebPos.settings.registersTab'), testId: 'pos-settings-tab-registers' },
      { value: 'shifts', label: t('venueSmartWebPos.settings.shiftsTab'), testId: 'pos-settings-tab-shifts' },
    ];
    if (reports) tabs.push({ value: 'today', label: t('venueSmartWebPos.settings.todayTab'), testId: 'pos-settings-tab-today' });
    tabs.push({ value: 'activity', label: t('venueSmartPos.settings.activity'), testId: 'pos-settings-tab-activity' });
    return tabs;
  }, [t, reports]);
  const tabs = useToolTab<SettingsTab>({ items, fallback: 'staff', control: tab });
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

  return (
    <Stack spacing={2} data-testid="pos-settings">
      <DuncitTabs {...tabs} items={items} idPrefix={TAB_PREFIX} aria-label={t('venueSmartWebPos.settings.tabsLabel')} searchable={false} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {tabs.value === 'staff' ? <StaffTab venueId={venueId} /> : null}
        {tabs.value === 'registers' ? (
          <Stack spacing={2}>
            <RegistersTab venueId={venueId} />
            {rules ? (
              <Stack spacing={0.5} data-testid="pos-settings-tax">
                <Typography variant="subtitle2" component="h2">
                  {t('venueSmartPos.tax.title')}
                </Typography>
                <Typography variant="body2">{venuePosTaxText(t, rules.tax_mode, rules.gst_pct)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {t('venueSmartPos.tax.hint')}
                </Typography>
              </Stack>
            ) : null}
          </Stack>
        ) : null}
        {tabs.value === 'shifts' ? money((currency) => <ShiftsTab venueId={venueId} symbol={currency} />) : null}
        {tabs.value === 'today' ? money((currency) => <TodayTab venueId={venueId} symbol={currency} />) : null}
        {tabs.value === 'activity' ? money((currency) => <ActivityTab venueId={venueId} symbol={currency} />) : null}
      </Box>
    </Stack>
  );
}
