import { Alert, AlertTitle, Link, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { crmLeadUrl } from '../leads-shared/crmLink';
import { OUTCOME_COLORS, OUTCOME_LABEL } from './copy';
import type { CrmLeadMoveResult, CrmLeadMoveRow } from './queries';

/** Why a lead did not move, or which of its fields went into its notes. */
function detailOf(row: CrmLeadMoveRow, t: Translate): string {
  if (row.reason) return row.reason;
  if (row.carried_fields.length === 0) return '';
  return t('marketing.moveLeads.keptInNotes', { vars: { fields: row.carried_fields.join(', ') } });
}

interface Props {
  result: CrmLeadMoveResult;
  onClose: () => void;
}

/** How the last move went: the counts, then each lead with its outcome and a link to where it lives now. */
export default function MoveResult({ result, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Alert severity={result.failed > 0 ? 'warning' : 'success'} onClose={onClose} closeText={t('marketing.moveLeads.closeResult')} data-testid="move-result">
      <AlertTitle>{t('marketing.moveLeads.resultTitle')}</AlertTitle>
      <Typography variant="body2">
        {t('marketing.moveLeads.result', { vars: { moved: String(result.moved), skipped: String(result.skipped), failed: String(result.failed) } })}
      </Typography>
      <List dense disablePadding aria-label={t('marketing.moveLeads.resultTitle')}>
        {result.rows.map((row) => (
          <ListItem key={row.lead_id} disableGutters data-testid={`move-row-${row.lead_id}`}>
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusChip size="small" status={row.outcome} colorMap={OUTCOME_COLORS} label={t(OUTCOME_LABEL[row.outcome])} />
                  <Typography variant="body2" component="span">
                    {row.name || row.lead_id}
                  </Typography>
                  {row.outcome !== 'FAILED' && (
                    <Link href={crmLeadUrl(result.to, row.lead_id)} target="_blank" rel="noopener noreferrer" variant="body2">
                      {t('marketing.moveLeads.openInCrm')}
                    </Link>
                  )}
                </Stack>
              }
              secondary={detailOf(row, t)}
            />
          </ListItem>
        ))}
      </List>
    </Alert>
  );
}
