import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DAY_OPTIONS, type DayOption } from './useDashboardDays';

interface RangeSelectProps {
  days: DayOption;
  onChange: (days: DayOption) => void;
}

/** The dashboard's window — the last 7, 30 or 90 days. One is always picked. */
export default function RangeSelect({ days, onChange }: Readonly<RangeSelectProps>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={days}
      aria-label={t('uploads.dashboard.rangeLabel')}
      onChange={(_event, next: DayOption | null) => {
        if (next !== null) onChange(next);
      }}
    >
      {DAY_OPTIONS.map((option) => (
        <ToggleButton key={option} value={option} data-testid={`uploads-range-${option}`}>
          {t('uploads.dashboard.rangeDays', { vars: { days: option } })}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
