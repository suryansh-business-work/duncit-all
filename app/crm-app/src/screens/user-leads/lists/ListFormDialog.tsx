import { Text } from 'tamagui';
import type { WaLeadFilter } from '@duncit/utils';

import { FormDialog } from '@/components/email-templates/FormDialog';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaLeadListForm, waLeadListDefaults, WaLeadListForm } from '@/forms/wa-lead-list';
import { CrmAppSaveUserLeadListDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

export interface ListDraft {
  /** The list being edited; a new one without it. */
  id?: string;
  name?: string;
  description?: string;
  kind: 'MANUAL' | 'SMART' | 'AI';
  /** What a saved-filter list matches; null for a manual one. */
  filter: WaLeadFilter | null;
}

interface Props {
  draft: ListDraft;
  onClose: () => void;
  onSaved: (name: string) => void;
}

const titleKey = (draft: ListDraft): string => {
  if (draft.id) return 'crmWaLeads.lists.editTitle';
  return draft.kind === 'MANUAL' ? 'crmWaLeads.lists.newTitle' : 'crmWaLeads.lists.saveTitle';
};

/** Names a list and saves it: a new manual one, a filter kept as a list, or changes to one. */
export function ListFormDialog({ draft, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('WaLeadLists');
  const form = useWaLeadListForm(
    {
      name: draft.name ?? waLeadListDefaults.name,
      description: draft.description ?? waLeadListDefaults.description,
    },
    async ({ name, description }) => {
      await run('save', async () => {
        await gqlRequest(CrmAppSaveUserLeadListDocument, {
          id: draft.id ?? null,
          // A saved list's kind and filter go back with it, or the server would drop them.
          input: { name, description, kind: draft.kind, filter: draft.filter },
        });
        haptics.success();
        onSaved(name);
      });
    },
  );
  return (
    <FormDialog
      open
      title={t(titleKey(draft))}
      submitLabel={t('shell.common.save')}
      cancelLabel={t('shell.common.cancel')}
      busy={busy !== null}
      error={error}
      onSubmit={form.submit}
      onCancel={onClose}
      testID="wa-list-dialog"
    >
      <Text color="$muted">
        {t(draft.kind === 'MANUAL' ? 'crmWaLeads.lists.manualHint' : 'crmWaLeads.lists.smartHint')}
      </Text>
      <WaLeadListForm control={form.control} />
    </FormDialog>
  );
}
