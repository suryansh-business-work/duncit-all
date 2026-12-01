import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import type { MutationWaUpdateUserLeadArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { Loader, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useWaAction } from '../../../components/wa-shared/useWaAction';
import { WaLeadEditForm, type WaLeadEditValues } from '../../../forms/wa-lead-edit';
import EditLeadDialog from '../EditLeadDialog';
import { useLeadFacets, useLeadLists } from '../useLeadFacets';
import { WA_EDIT_LEAD, type LeadDetail } from '../waLeads.gql';
import { toEditInput, toEditValues } from './leadRules';

interface Props {
  lead: LeadDetail;
  /** Reads the lead again after its number changed. */
  onChanged: () => void;
}

/** Every field of the lead a person may change; its number has a dialog of its own. */
export default function EditTab({ lead, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { suggestions } = useLeadFacets();
  const { manualOptions, loading, error: listsError } = useLeadLists();
  const { run, saving, error } = useWaAction('WaLeadEdit');
  const [update] = useMutation<{ waUpdateUserLead: LeadDetail | null }, MutationWaUpdateUserLeadArgs>(WA_EDIT_LEAD);
  const [changingNumber, setChangingNumber] = useState(false);

  const submit = (values: WaLeadEditValues) =>
    run('save', async () => {
      const known = listsError ? null : manualOptions.map((list) => list.value);
      await update({ variables: { id: lead.id, input: toEditInput(values, lead, known) } });
      notifySuccess(t('crmWaLeads.edit.saved'));
    });

  // The form needs the lists first: a lead's list that is not an option yet would look unpicked.
  if (loading && manualOptions.length === 0) return <Loader />;
  return (
    <SectionCard
      title={t('crmWaLeads.edit.title')}
      action={
        <DuncitButton size="small" onClick={() => setChangingNumber(true)}>
          {t('crmWaLeads.edit.changeNumber')}
        </DuncitButton>
      }
    >
      <Stack spacing={2}>
        {listsError && <Alert severity="warning">{parseApiError(listsError)}</Alert>}
        <WaLeadEditForm
          key={lead.id}
          defaultValues={toEditValues(lead)}
          lists={manualOptions}
          suggestions={suggestions}
          saving={saving}
          error={error}
          onSubmit={submit}
        />
      </Stack>
      <EditLeadDialog lead={changingNumber ? lead : null} onClose={() => setChangingNumber(false)} onSaved={onChanged} />
    </SectionCard>
  );
}
