import { useLayoutEffect, useMemo, useState } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';

import { StateView } from '@/components/StateView';
import { LeadForm, type LeadFormValues } from '@/forms/lead';
import { CrmAppLeadEditDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import {
  isLeadKind,
  LEAD_QUERY_FIELD,
  leadQueryFlags,
  type LeadKind,
} from '@/features/leads/leadKinds';
import { useLeadEditorFlow } from '@/features/leads/editor/useLeadEditorFlow';
import { useLeadEditorLists } from '@/features/leads/editor/useLeadEditorLists';
import { leadDefaults, leadToForm } from '@/features/leads/editor/values';
import type { AppStackParamList } from '@/navigation/types';

/** `openedId` is the lead the screen was opened on; null = a new lead. */
function LeadEditor({ kind, openedId }: Readonly<{ kind: LeadKind; openedId: string | null }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const flow = useLeadEditorFlow(kind, openedId);
  const loadFailed = t('crmApp.common.loadFailed');
  const { lists, error: listsError, refetch } = useLeadEditorLists(loadFailed);
  const variables = useMemo(
    () => ({ id: openedId ?? '', ...leadQueryFlags(kind) }),
    [openedId, kind],
  );
  const lead = useGqlQuery(CrmAppLeadEditDocument, variables, {
    fallbackError: loadFailed,
    skip: !openedId,
  });
  const saved = lead.data?.[LEAD_QUERY_FIELD[kind]] ?? null;
  const editing = flow.leadId !== null;

  useLayoutEffect(() => {
    navigation.setOptions({
      title: editing
        ? t('crmApp.editor.editTitle')
        : t('crmApp.editor.newTitle', { vars: { kind: t(`crmApp.kind.${kind}`) } }),
    });
  }, [editing, kind, navigation, t]);

  const initial = useMemo<LeadFormValues | null>(() => {
    if (!openedId) return leadDefaults(kind);
    return saved ? leadToForm(kind, saved) : null;
  }, [openedId, kind, saved]);

  const refetchAll = async () => {
    await Promise.all([refetch(), openedId ? lead.refetch() : Promise.resolve()]);
  };

  if (!lists || !initial) {
    // A lead that finished loading but is not there is "not found", whatever the read said.
    const leadMissing = Boolean(openedId) && !lead.loading && !saved;
    const leadFailure = leadMissing ? (lead.error ?? t('crmApp.lead.notFound')) : null;
    const failure = listsError ?? leadFailure;
    return (
      <StateView loading={!failure} error={failure} onRetry={failure ? refetchAll : undefined} />
    );
  }

  return (
    <LeadForm
      kind={kind}
      leadId={flow.leadId}
      initial={initial}
      lists={lists}
      onSubmit={(values) => flow.submit(values, initial)}
      onSubmitAndContinue={(values) => flow.submitAndContinue(values, initial)}
      notice={flow.notice}
      onCloseNotice={flow.clearNotice}
      onOpenLead={flow.openLead}
      intro={editing ? undefined : t('crmApp.editor.newHint')}
    />
  );
}

/** Create a lead of any kind, or edit one — opened from Leads (New lead) or a lead's card (Edit). */
export function LeadEditorScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'LeadEditor'>>();
  // "Create & Continue" puts the new lead's id on the route; the open form stays the one being filled in.
  const [openedId] = useState(params.id ?? null);
  if (!isLeadKind(params.kind)) return <StateView error={t('crmApp.lead.notFound')} />;
  return <LeadEditor kind={params.kind} openedId={openedId} />;
}
