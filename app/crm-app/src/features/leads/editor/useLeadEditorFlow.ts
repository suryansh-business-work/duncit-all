import { useState } from 'react';
import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useTranslation } from '@/hooks/useTranslation';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { AppStackParamList } from '@/navigation/types';
import { saveLead } from './saveLead';
import type { LeadFormValues } from './values';

/**
 * Save and navigation of the lead editor, as the portal's useLeadEditorFlow.
 * Save leaves: a lead that was new opens on its card, an edit returns to where
 * it came from. Save and continue stays, says so, and a new lead becomes an
 * edit of the lead it created, so the next save never makes a second one.
 */
export function useLeadEditorFlow(kind: LeadKind, openedId: string | null) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList, 'LeadEditor'>>();
  const [leadId, setLeadId] = useState(openedId);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (values: LeadFormValues) => {
    setNotice(null);
    const savedId = await saveLead(kind, leadId, values);
    // Only a screen opened without a lead ends on the new lead's card.
    if (openedId === null)
      navigation.dispatch(StackActions.replace('LeadDetail', { kind, id: savedId }));
    else navigation.goBack();
  };

  const submitAndContinue = async (values: LeadFormValues) => {
    setNotice(null);
    const savedId = await saveLead(kind, leadId, values);
    setNotice(leadId ? t('crm.forms.leadUpdated') : t('crm.forms.leadCreated'));
    if (leadId) return;
    setLeadId(savedId);
    // The route follows, so the screen comes back as this lead's edit if it is ever drawn anew.
    navigation.setParams({ id: savedId });
  };

  return {
    leadId,
    notice,
    clearNotice: () => setNotice(null),
    submit,
    submitAndContinue,
    openLead: (leadKind: LeadKind, id: string) =>
      navigation.push('LeadDetail', { kind: leadKind, id }),
  };
}
