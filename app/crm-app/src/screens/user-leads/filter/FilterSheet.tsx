import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { toWaFilterInput, WA_FILTER_LIMITS, type WaLeadFilter } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import {
  addGroup,
  canAddGroup,
  canAddRule,
  changeGroup,
  fromDraft,
  removeGroup,
  toDraft,
  type DraftGroup,
} from '@/features/wa-leads/filterDraft';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useLiveCount } from '@/features/wa-leads/useLiveCount';
import { useTranslation } from '@/hooks/useTranslation';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { ListFormDialog, type ListDraft } from '../lists/ListFormDialog';
import { AskAi } from './AskAi';
import { FilterGroupBox } from './FilterGroupBox';

interface Props {
  filter: WaLeadFilter | null;
  listId: string;
  facets: LeadFacets | null;
  onApply: (filter: WaLeadFilter | null) => void;
  onClose: () => void;
}

/** How many leads the filter being edited matches, or what is missing. */
function MatchCount({ filter, listId }: Readonly<{ filter: WaLeadFilter; listId: string }>) {
  const { t } = useTranslation();
  const { ready, count, error } = useLiveCount(filter, listId);
  if (error) return <StatusBox tone="danger" message={error} testID="wa-filter-count-error" />;
  const counted =
    count === null ? t('crmWaLeads.filter.counting') : t('crmWaLeads.filter.matches', { count });
  return (
    <Text fontWeight="700" role="status" aria-live="polite" testID="wa-filter-count">
      {ready ? counted : t('crmWaLeads.filter.unfinished')}
    </Text>
  );
}

/** Builds the advanced filter: rules, groups of rules, how many leads match, and keeping it as a list. */
export function FilterSheet({ filter, listId, facets, onApply, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(() => toDraft(filter));
  const [saving, setSaving] = useState<ListDraft | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const built = fromDraft(draft);
  const ready = toWaFilterInput(built);
  const change = (id: string) => (apply: (group: DraftGroup) => DraftGroup) =>
    setDraft((now) => changeGroup(now, id, apply));

  return (
    <LeadListSheet
      open
      title={t('crmWaLeads.filter.title')}
      onClose={onClose}
      testID="wa-filter-sheet"
    >
      <AskAi onFilter={(next) => setDraft(toDraft(next))} />
      <FilterGroupBox
        title={t('crmWaLeads.filter.rules')}
        group={draft.root}
        facets={facets}
        canAddRule={canAddRule(draft)}
        onChange={change(draft.root.id)}
        testID="wa-filter-root"
      />
      {draft.groups.map((group, index) => (
        <FilterGroupBox
          key={group.id}
          title={t('crmWaLeads.filter.group', { vars: { number: index + 1 } })}
          group={group}
          facets={facets}
          canAddRule={canAddRule(draft)}
          onChange={change(group.id)}
          onRemove={() => setDraft((now) => removeGroup(now, group.id))}
          testID={`wa-filter-group-${index}`}
        />
      ))}
      <YStack gap="$1">
        <DuncitButton
          label={t('crmWaLeads.filter.addGroup')}
          onPress={() => setDraft(addGroup)}
          variant="outline"
          size="sm"
          disabled={!canAddGroup(draft)}
          testID="wa-filter-add-group"
        />
        <Text color="$muted" fontSize="$2">
          {t('crmWaLeads.filter.limits', {
            vars: { rules: WA_FILTER_LIMITS.rules, groups: WA_FILTER_LIMITS.groups },
          })}
        </Text>
      </YStack>
      <MatchCount filter={built} listId={listId} />
      {saved ? <StatusBox tone="success" message={saved} testID="wa-filter-saved" /> : null}
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crmWaLeads.filter.apply')}
          onPress={() => onApply(ready)}
          disabled={!ready}
          testID="wa-filter-apply"
        />
        <DuncitButton
          label={t('crmWaLeads.filter.saveAsList')}
          onPress={() => setSaving({ kind: 'SMART', filter: ready })}
          variant="outline"
          disabled={!ready}
          testID="wa-filter-save"
        />
        <DuncitButton
          label={t('crmWaLeads.filter.clear')}
          onPress={() => onApply(null)}
          variant="ghost"
          testID="wa-filter-clear"
        />
      </XStack>
      {saving ? (
        <ListFormDialog
          draft={saving}
          onClose={() => setSaving(null)}
          onSaved={(name) => {
            setSaving(null);
            setSaved(t('crmWaLeads.lists.saved', { vars: { name } }));
          }}
        />
      ) : null}
    </LeadListSheet>
  );
}
