import { IconButton, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { formatDate } from '@duncit/datetime';
import { useTranslation } from '@duncit/shell';
import {
  CRM_ACTIVITY_PERIODS,
  CRM_ACTIVITY_STEPPED,
  crmActivityCanStepForward,
  crmActivityDay,
  crmActivityMonthLabel,
  crmActivityStep,
  type CrmActivityPeriod,
  type CrmActivityPick,
} from '@duncit/utils';

interface Props {
  pick: CrmActivityPick;
  onChange: (pick: CrmActivityPick) => void;
}

/** What the stepper shows for the day, month or year picked. */
function anchorText(pick: CrmActivityPick): string {
  const { anchor } = pick;
  if (pick.period === 'month') return crmActivityMonthLabel(crmActivityDay(new Date(anchor.getFullYear(), anchor.getMonth(), 1)));
  if (pick.period === 'year') return String(anchor.getFullYear());
  return formatDate(anchor);
}

/** A picked day, or nothing for a cleared or half-typed one. */
const dayOrNull = (value: Date | null) => (value && !Number.isNaN(value.getTime()) ? value : null);

/**
 * The periods (Today, Date, Month, Last 3 months, Year, Custom); a day, month
 * or year steps back and forth (never past today), Custom takes From and To.
 */
export default function ActivityPeriodPicker({ pick, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const choose = (period: CrmActivityPeriod) => onChange({ period, anchor: new Date(), from: pick.from, to: pick.to });
  const step = (by: 1 | -1) => onChange({ ...pick, anchor: crmActivityStep(pick, by) });

  return (
    <Stack spacing={1.5}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={pick.period}
        onChange={(_, next: CrmActivityPeriod | null) => next && choose(next)}
        aria-label={t('crmMyActivity.periodLabel')}
        sx={{ flexWrap: 'wrap', '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600 } }}
      >
        {CRM_ACTIVITY_PERIODS.map((period) => (
          <ToggleButton key={period} value={period} data-testid={`activity-period-${period}`}>
            {t(`crmMyActivity.period.${period}`)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {CRM_ACTIVITY_STEPPED.includes(pick.period) && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <IconButton size="small" aria-label={t('crmMyActivity.previous')} onClick={() => step(-1)}>
            <ChevronLeftIcon />
          </IconButton>
          <Typography component="output" aria-live="polite" data-testid="activity-anchor" sx={{ fontWeight: 700, minWidth: 140, textAlign: 'center' }}>
            {anchorText(pick)}
          </Typography>
          <IconButton size="small" aria-label={t('crmMyActivity.next')} onClick={() => step(1)} disabled={!crmActivityCanStepForward(pick)}>
            <ChevronRightIcon />
          </IconButton>
        </Stack>
      )}

      {pick.period === 'custom' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
          <DatePicker
            label={t('crmMyActivity.from')}
            value={pick.from ?? null}
            onChange={(value) => onChange({ ...pick, from: dayOrNull(value) })}
            maxDate={pick.to ?? new Date()}
            disableFuture
            slotProps={{ textField: { size: 'small' } }}
          />
          <DatePicker
            label={t('crmMyActivity.to')}
            value={pick.to ?? null}
            onChange={(value) => onChange({ ...pick, to: dayOrNull(value) })}
            minDate={pick.from ?? undefined}
            disableFuture
            slotProps={{ textField: { size: 'small' } }}
          />
        </Stack>
      )}
    </Stack>
  );
}
