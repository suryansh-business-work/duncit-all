import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { ContactDetail } from '@/features/whatsapp-generator/types';
import type { LeadOfPhone } from '@/features/whatsapp-generator/useLeadOfPhone';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { AddToLeadsSheet } from '../browser/AddToLeadsSheet';

interface Props {
  contact: ContactDetail;
  lead: LeadOfPhone;
  onAdded: () => void;
}

/** Whether the person is a lead, with the way to it; otherwise the button that makes them one. */
export function ContactLead({ contact, lead, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [adding, setAdding] = useState(false);
  if (!contact.phone)
    return (
      <StatusBox
        tone="warning"
        message={t('crmWaGen.person.noNumber')}
        testID="wa-contact-hidden"
      />
    );
  const found = lead.lead;
  return (
    <>
      {contact.is_lead ? (
        <StatusBox
          tone="success"
          message={lead.missing ? t('crmWaGen.person.leadGone') : t('crmWaGen.person.alreadyLead')}
          action={
            found ? (
              <DuncitButton
                label={t('crmWaGen.person.openLead')}
                onPress={() => navigation.navigate('UserLeadDetail', { id: found.id })}
                variant="outline"
                size="sm"
                testID="wa-contact-open-lead"
              />
            ) : undefined
          }
          testID="wa-contact-lead"
        />
      ) : (
        <DuncitButton
          label={t('crmWaGen.person.addLead')}
          onPress={() => setAdding(true)}
          fullWidth
          testID="wa-contact-add"
        />
      )}
      {adding ? (
        <AddToLeadsSheet
          selection={{ ids: [contact.id] }}
          count={1}
          onClose={() => setAdding(false)}
          onAdded={onAdded}
        />
      ) : null}
    </>
  );
}
