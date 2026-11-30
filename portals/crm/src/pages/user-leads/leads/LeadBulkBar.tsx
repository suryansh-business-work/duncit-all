import { Paper, Stack, Tooltip, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { LeadSelection } from './useLeadSelection';

interface Props {
  picked: Pick<LeadSelection, 'all' | 'count' | 'total' | 'selectAll' | 'clear'>;
  tagging: boolean;
  exporting: boolean;
  onEdit: () => void;
  onTag: () => void;
  onSend: () => void;
  onExport: () => void;
  onDelete: () => void;
}

/** What can be done with the ticked leads, or with every lead the view matches. */
export default function LeadBulkBar({ picked, tagging, exporting, onEdit, onTag, onSend, onExport, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const { all, count, total } = picked;
  const none = count === 0;

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="region" aria-label={t('crmWaLeads.bulk.label')} data-testid="wa-bulk-bar">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" role="status">
          {none ? t('crmWaLeads.bulk.none') : t('crmWaLeads.bulk.selected', { count })}
        </Typography>
        {!all && total > 0 && (
          <DuncitButton size="small" onClick={picked.selectAll}>
            {t('crmWaLeads.bulk.selectAll', { count: total })}
          </DuncitButton>
        )}
        {!none && (
          <DuncitButton size="small" color="inherit" onClick={picked.clear}>
            {t('crmWaLeads.bulk.clear')}
          </DuncitButton>
        )}
        <Stack direction="row" spacing={1} useFlexGap sx={{ ml: { md: 'auto' }, flexWrap: 'wrap' }}>
          <DuncitButton size="small" variant="contained" startIcon={<SendIcon />} disabled={none} onClick={onSend}>
            {t('crmWaLeads.bulk.send')}
          </DuncitButton>
          <DuncitButton size="small" variant="outlined" startIcon={<EditIcon />} disabled={none} onClick={onEdit}>
            {t('shell.common.edit')}
          </DuncitButton>
          <DuncitButton size="small" variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={none} loading={tagging} onClick={onTag}>
            {t('crmWaLeads.bulk.tag')}
          </DuncitButton>
          <DuncitButton size="small" variant="outlined" startIcon={<DownloadIcon />} disabled={total === 0} loading={exporting} onClick={onExport}>
            {t('crmWaLeads.bulk.export', { count: total })}
          </DuncitButton>
          <Tooltip title={all ? t('crmWaLeads.bulk.deleteTicked') : ''}>
            <span>
              <DuncitButton size="small" color="error" variant="outlined" startIcon={<DeleteIcon />} disabled={none || all} onClick={onDelete}>
                {t('shell.common.delete')}
              </DuncitButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>
    </Paper>
  );
}
