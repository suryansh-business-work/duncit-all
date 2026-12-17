import { useState } from 'react';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { REPORT_PERIOD_LABEL_KEYS } from '@duncit/utils';

import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { CustomPeriodDialog } from './CustomPeriodDialog';
import {
  DASHBOARD_PERIODS,
  type DashboardPeriod,
  type DashboardPeriodChoice,
  type DashboardWindow,
} from './dashboardPeriod';

interface Props {
  choice: DashboardPeriodChoice;
  window: DashboardWindow;
  onChange: (next: DashboardPeriodChoice) => void;
}

/**
 * Which period the dashboard reads: Today, This week, This month, Last 3
 * months, This year, This financial year or Custom, as pills, with the days
 * they cover written out
 * under them. Custom asks for its two days first and keeps the old period
 * when the dialog is closed.
 */
export function PeriodPicker({ choice, window, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const [custom, setCustom] = useState(false);

  const pick = (preset: DashboardPeriod) => {
    if (preset === 'CUSTOM') setCustom(true);
    else onChange({ preset, from: '', to: '' });
  };
  const range = t('studioApp.dashboard.period.range', {
    vars: { from: fmt.formatDay(window.days.from), to: fmt.formatDay(window.days.to) },
  });

  return (
    <>
      <StatementChoice
        testID="dashboard-period"
        label={t('studioApp.dashboard.period.label')}
        options={DASHBOARD_PERIODS.map((value) => ({
          value,
          label: t(REPORT_PERIOD_LABEL_KEYS[value]),
        }))}
        value={choice.preset}
        onChange={pick}
      />
      <XStack alignItems="center" gap={8} flexWrap="wrap">
        <Text testID="dashboard-period-range" fontSize={13} color="$muted">
          {range}
        </Text>
        {choice.preset === 'CUSTOM' ? (
          <XStack
            testID="dashboard-period-change"
            role="button"
            tabIndex={0}
            onPress={() => setCustom(true)}
            pressStyle={PRESS_STYLE.inline}
            minHeight={44}
            alignItems="center"
          >
            <Text fontSize={13} fontWeight="600" color="$accent">
              {t('studioApp.dashboard.period.change')}
            </Text>
          </XStack>
        ) : null}
      </XStack>
      <CustomPeriodDialog
        open={custom}
        from={choice.preset === 'CUSTOM' ? choice.from : window.days.from}
        to={choice.preset === 'CUSTOM' ? choice.to : window.days.to}
        onClose={() => setCustom(false)}
        onApply={(from, to) => {
          setCustom(false);
          onChange({ preset: 'CUSTOM', from, to });
        }}
      />
    </>
  );
}
