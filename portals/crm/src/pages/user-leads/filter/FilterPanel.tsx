import { useState } from 'react';
import { Alert, Divider, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BookmarkAddIcon from '@mui/icons-material/BookmarkAdd';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { parseApiError, toWaFilterInput, WA_FILTER_LIMITS, type WaLeadFilter } from '@duncit/utils';
import ListDialog, { type ListDraft } from '../lists/ListDialog';
import type { LeadFacets } from '../waLeads.gql';
import AskAiFilter from './AskAiFilter';
import {
  addGroup,
  addRule,
  canAddGroup,
  canAddRule,
  changeRule,
  fromDraft,
  removeGroup,
  removeRule,
  setMatch,
  toDraft,
  type DraftGroup,
} from './filterDraft';
import FilterGroupBox from './FilterGroupBox';
import { useLiveCount } from './useLiveCount';

interface Props {
  filter: WaLeadFilter | null;
  listId: string;
  facets: LeadFacets | null;
  onApply: (filter: WaLeadFilter | null) => void;
}

/** Builds the advanced filter: rules, groups of rules, how many leads match, and keeping it as a list. */
export default function FilterPanel({ filter, listId, facets, onApply }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => toDraft(filter));
  const [saving, setSaving] = useState<ListDraft | null>(null);
  const built = fromDraft(draft);
  const ready = toWaFilterInput(built);
  const { count, counting, error } = useLiveCount(built, listId);
  const moreRules = canAddRule(draft);

  const boxProps = (group: DraftGroup) => ({
    group,
    facets,
    canAddRule: moreRules,
    onMatch: (match: 'ALL' | 'ANY') => setDraft((now) => setMatch(now, group.id, match)),
    onAddRule: () => setDraft((now) => addRule(now, group.id)),
    onChangeRule: (rule: DraftGroup['rules'][number]) => setDraft((now) => changeRule(now, group.id, rule)),
    onRemoveRule: (ruleId: string) => setDraft((now) => removeRule(now, group.id, ruleId)),
  });

  const matchText = () => {
    if (!ready) return t('crmWaLeads.filter.unfinished');
    if (counting || count === null) return t('crmWaLeads.filter.counting');
    return t('crmWaLeads.filter.matches', { count });
  };

  return (
    <Stack spacing={2} data-testid="wa-filter-panel">
      <AskAiFilter onFilter={(next) => setDraft(toDraft(next))} />
      <Divider />
      <FilterGroupBox title={t('crmWaLeads.filter.rules')} {...boxProps(draft.root)} />
      {draft.groups.map((group, index) => (
        <FilterGroupBox
          key={group.id}
          title={t('crmWaLeads.filter.group', { vars: { number: index + 1 } })}
          {...boxProps(group)}
          onRemove={() => setDraft((now) => removeGroup(now, group.id))}
        />
      ))}
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <DuncitButton size="small" startIcon={<AddIcon />} disabled={!canAddGroup(draft)} onClick={() => setDraft(addGroup)}>
          {t('crmWaLeads.filter.addGroup')}
        </DuncitButton>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crmWaLeads.filter.limits', { vars: { rules: WA_FILTER_LIMITS.rules, groups: WA_FILTER_LIMITS.groups } })}
        </Typography>
      </Stack>
      <Divider />
      {error ? (
        <Alert severity="error">{parseApiError(error)}</Alert>
      ) : (
        <Typography role="status" variant="subtitle2" data-testid="wa-filter-count">
          {matchText()}
        </Typography>
      )}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton variant="contained" disabled={!ready} onClick={() => onApply(ready)}>
          {t('crmWaLeads.filter.apply')}
        </DuncitButton>
        <DuncitButton
          startIcon={<BookmarkAddIcon />}
          disabled={!ready}
          onClick={() => setSaving({ kind: 'SMART', filter: ready })}
        >
          {t('crmWaLeads.filter.saveAsList')}
        </DuncitButton>
        <DuncitButton color="inherit" onClick={() => onApply(null)}>
          {t('crmWaLeads.filter.clear')}
        </DuncitButton>
      </Stack>
      <ListDialog draft={saving} onClose={() => setSaving(null)} />
    </Stack>
  );
}
