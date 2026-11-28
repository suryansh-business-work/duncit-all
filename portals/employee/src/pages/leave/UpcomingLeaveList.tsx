import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard, StatusChip } from '@duncit/ui';
import { HR_HALF_DAY_KEYS, HR_LEAVE_STATUS_COLORS, HR_LEAVE_STATUS_KEYS } from '@duncit/utils';
import { dayCount, dayRange } from '../../lib/hr-format';
import type { UpcomingLeave } from './queries';

/** Waiting and approved leave that has not ended yet, soonest first. */
export default function UpcomingLeaveList({ upcoming }: Readonly<{ upcoming: UpcomingLeave[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('employeeSelf.leave.upcomingTitle')}>
      {upcoming.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="leave-upcoming-empty">
          {t('employeeSelf.leave.upcomingEmpty')}
        </Typography>
      ) : (
        <List disablePadding aria-label={t('employeeSelf.leave.upcomingTitle')}>
          {upcoming.map((leave) => {
            const days = dayCount(t, leave.days);
            return (
              <ListItem
                key={leave.id}
                disableGutters
                divider
                secondaryAction={<StatusChip status={leave.status} colorMap={HR_LEAVE_STATUS_COLORS} label={t(HR_LEAVE_STATUS_KEYS[leave.status])} />}
              >
                <ListItemText
                  primary={leave.leave_type_name}
                  secondary={[dayRange(t, leave.start_date, leave.end_date), leave.half_day ? t(HR_HALF_DAY_KEYS[leave.half_day]) : days].join(' · ')}
                />
              </ListItem>
            );
          })}
        </List>
      )}
    </SectionCard>
  );
}
