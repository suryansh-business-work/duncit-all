import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { SectionCard, StatusChip } from '@duncit/ui';
import { HR_BANK_REQUEST_STATUS_COLORS, HR_BANK_REQUEST_STATUS_KEYS } from '@duncit/utils';
import type { BankChangeRecord } from './queries';

/** My earlier salary-account changes, newest first, with HR's note on each it decided. */
export default function BankHistoryList({ history }: Readonly<{ history: BankChangeRecord[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('employeeSelf.bank.historyTitle')}>
      {history.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="bank-history-empty">
          {t('employeeSelf.bank.historyEmpty')}
        </Typography>
      ) : (
        <List disablePadding aria-label={t('employeeSelf.bank.historyTitle')} data-testid="bank-history">
          {history.map((change) => (
            <ListItem
              key={change.id}
              disableGutters
              divider
              secondaryAction={<StatusChip status={change.status} colorMap={HR_BANK_REQUEST_STATUS_COLORS} label={t(HR_BANK_REQUEST_STATUS_KEYS[change.status])} />}
            >
              <ListItemText
                primary={[change.bank_name, change.account_number_masked, change.ifsc].filter(Boolean).join(' · ')}
                secondary={[
                  change.created_at && t('employeeSelf.bank.askedOn', { vars: { date: formatDateTime(change.created_at) } }),
                  change.decision_note && t('employeeSelf.bank.hrNote', { vars: { note: change.decision_note } }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </ListItem>
          ))}
        </List>
      )}
    </SectionCard>
  );
}
