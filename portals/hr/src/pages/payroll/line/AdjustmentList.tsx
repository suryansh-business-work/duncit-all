import { List, ListItem, ListItemText, Stack, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { HR_ADJUSTMENT_TYPE_KEYS } from '@duncit/utils';
import { payrollMoney } from '../labels';
import type { PayrollLineDetail } from '../queries';

interface Props {
  line: PayrollLineDetail;
  /** Absent once the run has left draft: adjustments are then read-only. */
  onRemove?: (adjustmentId: string) => Promise<boolean>;
}

/** HR's one-off earnings and deductions on this salary, who added each, and a remove while the run is a draft. */
export default function AdjustmentList({ line, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.75} data-testid="hr-line-adjustments">
      <Typography variant="subtitle2" component="h3">
        {t('hrOps.payroll.line.adjustments')}
      </Typography>
      {line.adjustments.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('hrOps.payroll.line.noAdjustments')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={t('hrOps.payroll.line.adjustments')}>
          {line.adjustments.map((adjustment) => {
            const vars = { label: adjustment.label, amount: payrollMoney(adjustment.amount, line.currency) };
            const by = adjustment.at ? t('hrOps.payroll.run.stepByAt', { vars: { name: adjustment.by, when: formatDateTime(adjustment.at) } }) : adjustment.by;
            return (
              <ListItem
                key={adjustment.id}
                disableGutters
                divider
                secondaryAction={
                  onRemove && (
                    <Tooltip title={t('hrOps.payroll.line.removeAdjustment')}>
                      <DuncitIconButton
                        edge="end"
                        aria-label={t('hrOps.payroll.line.removeAdjustmentNamed', { vars: { label: adjustment.label } })}
                        onClick={() => fireAndForget(onRemove(adjustment.id), logs.portal.hr, 'AdjustmentList', 'remove')}
                        data-testid={`hr-line-adjustment-remove-${adjustment.id}`}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </DuncitIconButton>
                    </Tooltip>
                  )
                }
              >
                <ListItemText
                  primary={adjustment.type === 'DEDUCTION' ? t('hrOps.payroll.line.adjustmentMinus', { vars }) : t('hrOps.payroll.line.adjustmentPlus', { vars })}
                  secondary={[t(HR_ADJUSTMENT_TYPE_KEYS[adjustment.type]), adjustment.note, by].filter(Boolean).join(' · ')}
                />
              </ListItem>
            );
          })}
        </List>
      )}
    </Stack>
  );
}
