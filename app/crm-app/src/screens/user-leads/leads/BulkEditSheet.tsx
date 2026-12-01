import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import type { LeadSuggestions } from '@/features/wa-leads/types';
import type { WaOption } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { toWaBulkUpdate, WaBulkEditForm, type WaBulkEditValues } from '@/forms/wa-bulk-edit';
import type { WaSelectionInput } from '@/generated/graphql/graphql';
import { CrmAppBulkUpdateUserLeadsDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

interface Props {
  selection: WaSelectionInput;
  count: number;
  lists: WaOption[];
  suggestions: LeadSuggestions;
  onClose: () => void;
  /** How many leads changed. */
  onSaved: (changed: number) => void;
}

/** Changes the same things on every picked lead. */
export function BulkEditSheet({
  selection,
  count,
  lists,
  suggestions,
  onClose,
  onSaved,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLeadsBulkEdit');
  const submit = (values: WaBulkEditValues) =>
    run('save', async () => {
      const { waBulkUpdateLeads } = await gqlRequest(CrmAppBulkUpdateUserLeadsDocument, {
        input: { selection, ...toWaBulkUpdate(values) },
      });
      haptics.success();
      onSaved(waBulkUpdateLeads);
    });
  return (
    <LeadListSheet
      open
      title={t('crmWaLeads.bulk.editTitle', { count })}
      onClose={onClose}
      busy={busy !== null}
      testID="wa-bulk-sheet"
    >
      <Text color="$muted">{t('crmWaLeads.bulk.editHint')}</Text>
      <WaBulkEditForm
        lists={lists}
        suggestions={suggestions}
        submitLabel={t('crmWaLeads.bulk.apply', { count })}
        busy={busy !== null}
        error={error}
        onSubmit={(values) =>
          fireAndForget(submit(values), logs.crmApp, 'crm-app/WaLeadsBulkEdit', 'submit')
        }
      />
    </LeadListSheet>
  );
}
