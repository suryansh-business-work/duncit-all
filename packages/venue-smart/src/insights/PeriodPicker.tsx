import { useState } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { REPORT_PERIOD_LABEL_KEYS, REPORT_PERIODS, type ReportPeriod, type ReportPeriodChoice } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import CustomPeriodDialog from './CustomPeriodDialog';
import type { PeriodDateField } from './forms/custom-period';
import type { InsightWindow } from './insightWindow';

interface Props {
  choice: ReportPeriodChoice;
  window: InsightWindow;
  DateField: PeriodDateField;
  onChange: (next: ReportPeriodChoice) => void;
}

/**
 * Which period the report reads: the Venue Studio app's periods and labels
 * (Today, This week, This month, Last 3 months, This year, This financial
 * year, Custom), with the days they cover written out under them. Custom asks
 * for its two days first and keeps the old period when the dialog is closed.
 */
export default function PeriodPicker({ choice, window, DateField, onChange }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const fmt = useDateFormat({ timeZoneAware: true });
  const [custom, setCustom] = useState(false);
  const pick = (preset: ReportPeriod) => {
    if (preset === 'CUSTOM') setCustom(true);
    else onChange({ preset, from: '', to: '' });
  };
  const isCustom = choice.preset === 'CUSTOM';
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }} role="group" aria-label={t('venueSmartWebFloor.period.label')}>
        {REPORT_PERIODS.map((preset) => (
          <Chip
            key={preset}
            label={t(REPORT_PERIOD_LABEL_KEYS[preset])}
            color={preset === choice.preset ? 'primary' : 'default'}
            variant={preset === choice.preset ? 'filled' : 'outlined'}
            aria-pressed={preset === choice.preset}
            onClick={() => pick(preset)}
            data-testid={`period-${preset}`}
          />
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="period-range">
          {t('venueSmartWebFloor.period.range', { vars: { from: fmt.formatDay(window.days.from), to: fmt.formatDay(window.days.to) } })}
        </Typography>
        {isCustom ? (
          <DuncitButton size="small" onClick={() => setCustom(true)} data-testid="period-change">
            {t('venueSmartWebFloor.period.change')}
          </DuncitButton>
        ) : null}
      </Stack>
      {custom ? (
        <CustomPeriodDialog
          from={isCustom ? choice.from : window.days.from}
          to={isCustom ? choice.to : window.days.to}
          DateField={DateField}
          onClose={() => setCustom(false)}
          onApply={(from, to) => {
            setCustom(false);
            onChange({ preset: 'CUSTOM', from, to });
          }}
        />
      ) : null}
    </Stack>
  );
}
