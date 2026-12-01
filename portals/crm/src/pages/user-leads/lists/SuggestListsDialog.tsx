import { useEffect, useRef } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { Loader } from '@duncit/ui';
import { fromWaFilter } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { groupText, ruleText } from '../filter/ruleText';
import { WA_SUGGEST_LISTS, type LeadFacets, type ListSuggestion } from '../waLeads.gql';
import type { ListDraft } from './ListDialog';

interface Props {
  facets: LeadFacets | null;
  onClose: () => void;
  onPick: (draft: ListDraft) => void;
}

function SuggestionRow({ item, facets, onPick }: Readonly<{ item: ListSuggestion; facets: LeadFacets | null; onPick: (draft: ListDraft) => void }>) {
  const { t } = useTranslation();
  const filter = fromWaFilter(item.filter);
  const lines = [...filter.rules.map((rule) => ruleText(rule, t, facets)), ...filter.groups.map((group) => groupText(group, t, facets))];
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} data-testid="wa-list-suggestion">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
        <Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2">{item.name}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {item.description}
          </Typography>
          <Typography variant="caption">{lines.join(' / ')}</Typography>
          <Typography variant="caption">{t('crmWaLeads.lists.leads', { count: item.leads_count })}</Typography>
        </Stack>
        <DuncitButton
          size="small"
          variant="outlined"
          aria-label={t('crmWaLeads.lists.saveNamed', { vars: { name: item.name } })}
          onClick={() => onPick({ kind: 'AI', name: item.name, description: item.description, filter })}
        >
          {t('shell.common.save')}
        </DuncitButton>
      </Stack>
    </Paper>
  );
}

/** Lists AI thinks would be useful. Each is kept only when the person saves it. */
export default function SuggestListsDialog({ facets, onClose, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, saving, error } = useWaAction('WaLeadLists');
  const [suggest, { data }] = useMutation<{ waAiSuggestLists: ListSuggestion[] }>(WA_SUGGEST_LISTS);
  const items = data?.waAiSuggestLists ?? [];
  const asked = useRef(false);

  const ask = () => fireAndForget(run('suggest', () => suggest()), logs.portal.crm, 'WaLeadLists', 'suggest');
  // The dialog is the question, so it asks once as it opens; each ask costs an AI call.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    ask();
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('crmWaLeads.lists.suggestTitle')}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {error && <Alert severity="error">{error}</Alert>}
          {saving && <Loader label={t('crmWaLeads.lists.suggesting')} sx={{ py: 4 }} />}
          {!saving && !error && data && items.length === 0 && <Alert severity="info">{t('crmWaLeads.lists.noSuggestions')}</Alert>}
          {!saving && items.map((item) => <SuggestionRow key={item.name} item={item} facets={facets} onPick={onPick} />)}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton disabled={saving} onClick={ask}>
          {t('crmWaLeads.lists.suggestAgain')}
        </DuncitButton>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
