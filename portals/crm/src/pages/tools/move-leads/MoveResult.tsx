import { Link as RouterLink } from 'react-router';
import { Alert, AlertTitle, Link, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { CRM_MOVE_OUTCOME_KEY, CRM_MOVE_OUTCOME_TONE, crmMoveRowDetail } from '@duncit/utils';
import type { CrmLeadMoveResult } from '../../../api/leadMove.gql';
import { leadDetailPath } from '../../../lib/leadKinds';

interface Props {
  result: CrmLeadMoveResult;
  onClose: () => void;
}

/** How the last move went: the counts, then each lead with its outcome and a link to where it lives now. */
export default function MoveResult({ result, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Alert severity={result.failed > 0 ? 'warning' : 'success'} onClose={onClose} closeText={t('shell.common.close')} data-testid="move-result">
      <AlertTitle>{t('crm.moveLeads.resultTitle')}</AlertTitle>
      <Typography variant="body2">
        {t('crm.moveLeads.result', { vars: { moved: String(result.moved), skipped: String(result.skipped), failed: String(result.failed) } })}
      </Typography>
      <List dense disablePadding aria-label={t('crm.moveLeads.resultTitle')}>
        {result.rows.map((row) => (
          <ListItem key={row.lead_id} disableGutters data-testid={`move-row-${row.lead_id}`}>
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusChip size="small" status={row.outcome} colorMap={CRM_MOVE_OUTCOME_TONE} label={t(CRM_MOVE_OUTCOME_KEY[row.outcome])} />
                  <Typography variant="body2" component="span">
                    {row.name || row.lead_id}
                  </Typography>
                  {row.outcome !== 'FAILED' && (
                    <Link component={RouterLink} to={leadDetailPath(result.to, row.lead_id)} variant="body2">
                      {t('crm.moveLeads.openLead')}
                    </Link>
                  )}
                </Stack>
              }
              secondary={crmMoveRowDetail(row, t)}
            />
          </ListItem>
        ))}
      </List>
    </Alert>
  );
}
