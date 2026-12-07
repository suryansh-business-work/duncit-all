import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

export const DAY_CHOICES = [7, 30, 90] as const;
export type Days = (typeof DAY_CHOICES)[number];

/** The period a dashboard covers: the last 7, 30 or 90 days. */
export default function DaysPicker({ value, onChange }: Readonly<{ value: Days; onChange: (days: Days) => void }>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      aria-label={t('externalSurveys.format.period')}
      onChange={(_, next: Days | null) => {
        if (next) onChange(next);
      }}
    >
      {DAY_CHOICES.map((days) => (
        <ToggleButton key={days} value={days} data-testid={`days-${days}`}>
          {t('externalSurveys.format.lastDays', { vars: { n: days } })}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
