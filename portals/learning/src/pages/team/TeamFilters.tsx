import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parseISO } from 'date-fns';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { portalName } from '../../lib/learning';
import { STAFF_LEARNING_PORTALS } from '../../lib/queries';
import { DAY_KEY, MAX_REPORT_DAYS } from '../../lib/range';
import type { StaffLearningPortalsData } from '../../lib/types';
import type { TeamFilters as Filters } from './useTeamFilters';

/** Portal and date range, in the admin-configured date format; a range the server would refuse says so beside the picker. */
export default function TeamFilters({ filters }: Readonly<{ filters: Filters }>) {
  const { t } = useTranslation();
  const { dateInputFormat } = useDateFormat({ timeZoneAware: true });
  const { data } = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const portals = data?.staffLearningPortals ?? [];
  const problem = filters.problem;
  let helper: string | undefined;
  if (problem === 'order') helper = t('learning.team.rangeOrder');
  else if (problem === 'tooLong') helper = t('learning.team.rangeTooLong', { vars: { days: MAX_REPORT_DAYS } });

  const pick = (apply: (day: string | null) => void) => (date: Date | null) => apply(date && isValid(date) ? format(date, DAY_KEY) : null);
  const pickerProps = { format: dateInputFormat, disableFuture: true } as const;

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-start' } }}>
      <TextField
        select
        size="small"
        label={t('learning.team.portal')}
        value={filters.portal ?? ''}
        onChange={(event) => filters.setPortal(event.target.value || null)}
        sx={{ minWidth: (theme) => theme.spacing(24) }}
      >
        <MenuItem value="">{t('learning.team.allPortals')}</MenuItem>
        {portals.map((entry) => (
          <MenuItem key={entry.portal} value={entry.portal}>
            {portalName(t, entry)}
          </MenuItem>
        ))}
      </TextField>
      <DatePicker
        label={t('learning.team.from')}
        value={parseISO(filters.from)}
        onChange={pick(filters.setFrom)}
        {...pickerProps}
        slotProps={{ textField: { size: 'small', error: problem !== null, helperText: helper } }}
      />
      <DatePicker
        label={t('learning.team.to')}
        value={parseISO(filters.to)}
        onChange={pick(filters.setTo)}
        {...pickerProps}
        slotProps={{ textField: { size: 'small', error: problem !== null } }}
      />
    </Stack>
  );
}
