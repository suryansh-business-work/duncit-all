import { Paper, Stack, Typography } from '@mui/material';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { PickedRows } from '@duncit/table';

interface Props {
  picked: { all: boolean; range: PickedRows | null; count: number; total: number; selectAll: () => void; clear: () => void };
  onSelectRows: () => void;
  onRemove: () => void;
}

/** What is picked in a saved audience, and taking it out. */
export default function MemberBulkBar({ picked, onSelectRows, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { all, range, count, total } = picked;
  const none = count === 0;
  const status = () => {
    if (range) return t('shell.rowRange.selected', { count, vars: { from: range.from, to: range.to } });
    return none ? t('marketing.crmAudience.remove.none') : t('marketing.crmAudience.remove.selected', { count });
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} role="region" aria-label={t('marketing.crmAudience.remove.barLabel')} data-testid="crm-member-bar">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2" role="status">
          {status()}
        </Typography>
        {!all && total > 0 && (
          <DuncitButton size="small" onClick={picked.selectAll}>
            {t('marketing.crmAudience.remove.selectAll', { count: total })}
          </DuncitButton>
        )}
        {total > 0 && (
          <DuncitButton size="small" startIcon={<FormatListNumberedIcon />} onClick={onSelectRows}>
            {t('shell.rowRange.open')}
          </DuncitButton>
        )}
        {!none && (
          <DuncitButton size="small" color="inherit" onClick={picked.clear}>
            {t('marketing.crmAudience.remove.clear')}
          </DuncitButton>
        )}
        <DuncitButton
          size="small"
          color="error"
          variant="outlined"
          startIcon={<PersonRemoveIcon />}
          disabled={none}
          onClick={onRemove}
          sx={{ ml: { md: 'auto' } }}
        >
          {t('marketing.crmAudience.remove.action')}
        </DuncitButton>
      </Stack>
    </Paper>
  );
}
