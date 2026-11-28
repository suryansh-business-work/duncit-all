import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import type { LeaveAdjustmentRow } from '../../../../leave/queries';

/** HR's adjustments to this person's balances for the year, newest first: how many days, why and by whom. */
export default function LeaveAdjustmentsList({ adjustments }: Readonly<{ adjustments: readonly LeaveAdjustmentRow[] }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} data-testid="hr-leave-adjustments">
      <Typography variant="subtitle2" component="h3">
        {t('hrOps.leave.balance.adjustmentsTitle')}
      </Typography>
      {adjustments.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('hrOps.leave.balance.adjustmentsEmpty')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={t('hrOps.leave.balance.adjustmentsTitle')}>
          {adjustments.map((adjustment) => {
            const plural = { count: Math.abs(adjustment.days), vars: { type: adjustment.leave_type_name } };
            return (
              <ListItem key={adjustment.id} disableGutters divider>
                <ListItemText
                  primary={adjustment.days > 0 ? t('hrOps.leave.balance.added', plural) : t('hrOps.leave.balance.removed', plural)}
                  secondary={
                    adjustment.created_at
                      ? t('hrOps.leave.balance.adjustedByAt', { vars: { note: adjustment.note, name: adjustment.by, when: formatDateTime(adjustment.created_at) } })
                      : t('hrOps.leave.balance.adjustedBy', { vars: { note: adjustment.note, name: adjustment.by } })
                  }
                />
              </ListItem>
            );
          })}
        </List>
      )}
    </Stack>
  );
}
