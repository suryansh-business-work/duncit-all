import { Paper, Stack, Typography } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import SelectAllIcon from '@mui/icons-material/SelectAll';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import type { ContactSelection } from './useContactSelection';

interface Props {
  selection: ContactSelection;
  onAdd: () => void;
}

function statusLine(t: Translate, { all, count }: ContactSelection): string {
  if (all) return t('crmWaGen.bulk.allSelected', { count });
  return count > 0 ? t('crmWaGen.bulk.selected', { count }) : t('crmWaGen.bulk.none');
}

/** How many people are selected, everyone the view matches, and adding them to leads. */
export default function BulkBar({ selection, onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  const { total, all, count, selectAll, clear } = selection;
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={t('crmWaGen.bulk.label')}
      sx={{ p: 1, position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper' }}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" role="status" sx={{ fontWeight: 700, flex: 1, minWidth: 160 }}>
          {statusLine(t, selection)}
        </Typography>
        {all || total === 0 ? null : (
          <DuncitButton size="small" startIcon={<SelectAllIcon />} onClick={selectAll}>
            {t('crmWaGen.bulk.selectAll', { count: total })}
          </DuncitButton>
        )}
        {count > 0 ? (
          <DuncitButton size="small" onClick={clear}>
            {t('crmWaGen.bulk.clear')}
          </DuncitButton>
        ) : null}
        <DuncitButton size="small" variant="contained" startIcon={<PersonAddIcon />} disabled={count === 0} onClick={onAdd}>
          {t('crmWaGen.bulk.add')}
        </DuncitButton>
      </Stack>
    </Paper>
  );
}
