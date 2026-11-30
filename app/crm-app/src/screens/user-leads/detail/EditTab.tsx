import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { toEditInput, toEditValues, type LeadDetail } from '@/features/wa-leads/leadRules';
import { useLeadFacets } from '@/features/wa-leads/useLeadFacets';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaLists } from '@/features/wa/useWaLists';
import { WaLeadEditForm, type WaLeadEditValues } from '@/forms/wa-lead-edit';
import { CrmAppUpdateUserLeadDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

interface Props {
  lead: LeadDetail;
  onChanged: () => void;
}

/** Every field of the lead a person may change; its number has a form of its own. */
export function EditTab({ lead, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { suggestions } = useLeadFacets();
  const lists = useWaLists();
  const [saved, setSaved] = useState(false);
  const { run, busy, error } = useWaAction('UserLeadEdit');

  const submit = async (values: WaLeadEditValues) => {
    setSaved(false);
    const done = await run('save', async () => {
      const known = lists.error ? null : lists.manual.map((list) => list.value);
      await gqlRequest(CrmAppUpdateUserLeadDocument, {
        id: lead.id,
        input: toEditInput(values, lead, known),
      });
      haptics.success();
      onChanged();
    });
    setSaved(done);
  };

  // The form needs the lists first: a lead's list that is not an option yet would look unpicked.
  if (!lists.loaded && !lists.error) return <StateView loading />;
  return (
    <FormLayout testID="wa-edit">
      {saved ? (
        <StatusBox tone="success" message={t('crmWaLeads.edit.saved')} testID="wa-edit-saved" />
      ) : null}
      <DuncitButton
        label={t('crmWaLeads.edit.changeNumber')}
        onPress={() => navigation.navigate('UserLeadEditor', { id: lead.id })}
        variant="outline"
        size="sm"
        testID="wa-edit-number"
      />
      {lists.error ? <StatusBox tone="warning" message={lists.error} /> : null}
      <WaLeadEditForm
        key={lead.id}
        defaultValues={toEditValues(lead)}
        lists={lists.manual}
        suggestions={suggestions}
        saving={busy !== null}
        error={error}
        onSubmit={(values) =>
          fireAndForget(submit(values), logs.crmApp, 'crm-app/UserLeadEdit', 'submit')
        }
      />
    </FormLayout>
  );
}
