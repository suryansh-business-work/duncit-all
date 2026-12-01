import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, YStack } from 'tamagui';
import { fromWaFilter } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { filterText } from '@/features/wa-leads/ruleText';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppSuggestUserLeadListsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { gqlRequest } from '@/services/graphql.client';
import { ListFormDialog, type ListDraft } from './ListFormDialog';

type Suggestion = ResultOf<typeof CrmAppSuggestUserLeadListsDocument>['waAiSuggestLists'][number];

interface Props {
  facets: LeadFacets | null;
  onClose: () => void;
  /** A suggestion was saved as a list. */
  onSaved: (name: string) => void;
}

function SuggestionRow({
  item,
  facets,
  onPick,
}: Readonly<{ item: Suggestion; facets: LeadFacets | null; onPick: (draft: ListDraft) => void }>) {
  const { t } = useTranslation();
  const filter = fromWaFilter(item.filter);
  return (
    <YStack {...SURFACE} gap="$1" testID={`wa-suggestion-${item.name}`}>
      <Text fontWeight="700">{item.name}</Text>
      <Text color="$muted">{item.description}</Text>
      <Text fontSize="$2">{filterText(filter, t, facets)}</Text>
      <Text fontSize="$2">{t('crmWaLeads.lists.leads', { count: item.leads_count })}</Text>
      <DuncitButton
        label={t('shell.common.save')}
        accessibilityLabel={t('crmWaLeads.lists.saveNamed', { vars: { name: item.name } })}
        onPress={() =>
          onPick({ kind: 'AI', name: item.name, description: item.description, filter })
        }
        variant="outline"
        size="sm"
        testID={`wa-suggestion-${item.name}-save`}
      />
    </YStack>
  );
}

/** Lists AI thinks would be useful. Each is kept only when the person saves it. */
export function SuggestListsSheet({ facets, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLeadLists');
  const [items, setItems] = useState<readonly Suggestion[] | null>(null);
  const [draft, setDraft] = useState<ListDraft | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const asked = useRef(false);

  const ask = useCallback(
    () =>
      fireAndForget(
        run('suggest', async () => {
          const { waAiSuggestLists } = await gqlRequest(CrmAppSuggestUserLeadListsDocument, {});
          setItems(waAiSuggestLists);
        }),
        logs.crmApp,
        'crm-app/WaLeadLists',
        'suggest',
      ),
    [run],
  );
  // The sheet is the question, so it asks once as it opens; each ask costs an AI call.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    ask();
  }, [ask]);

  return (
    <LeadListSheet
      open
      title={t('crmWaLeads.lists.suggestTitle')}
      onClose={onClose}
      testID="wa-suggest-sheet"
    >
      {error ? <StatusBox tone="danger" message={error} testID="wa-suggest-error" /> : null}
      {saved ? <StatusBox tone="success" message={saved} testID="wa-suggest-saved" /> : null}
      {busy ? (
        <>
          <Text role="status">{t('crmWaLeads.lists.suggesting')}</Text>
          <StateView loading rows={3} />
        </>
      ) : null}
      {!busy && !error && items?.length === 0 ? (
        <StatusBox tone="info" message={t('crmWaLeads.lists.noSuggestions')} />
      ) : null}
      {busy
        ? null
        : items?.map((item) => (
            <SuggestionRow key={item.name} item={item} facets={facets} onPick={setDraft} />
          ))}
      <DuncitButton
        label={t('crmWaLeads.lists.suggestAgain')}
        onPress={ask}
        variant="ghost"
        disabled={busy !== null}
        testID="wa-suggest-again"
      />
      {draft ? (
        <ListFormDialog
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={(name) => {
            setDraft(null);
            setSaved(t('crmWaLeads.lists.saved', { vars: { name } }));
            onSaved(name);
          }}
        />
      ) : null}
    </LeadListSheet>
  );
}
