import { useLayoutEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { waPersonName, waPhoneLabel } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { TabBar } from '@/components/TabBar';
import { MOBILE } from '@/constants/design';
import type { ContactDetail } from '@/features/whatsapp-generator/types';
import { useLeadOfPhone } from '@/features/whatsapp-generator/useLeadOfPhone';
import { CrmAppWhatsappContactDocument } from '@/graphql/whatsappGenerator';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { WaChat } from '@/screens/wa/chat/WaChat';
import { DuncitUserCard } from '@/screens/wa/DuncitUserCard';
import { WaPhoto } from '@/screens/wa/WaPhoto';
import { ContactFacts } from './ContactFacts';
import { ContactLead } from './ContactLead';

type Tab = 'facts' | 'messages';

function ContactBody({
  contact,
  onAdded,
}: Readonly<{ contact: ContactDetail; onAdded: () => void }>) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('facts');
  const lead = useLeadOfPhone(contact.phone, contact.is_lead);
  const hidden = t('crmWa.common.hiddenNumber');
  const name = waPersonName(contact, hidden);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'facts', label: t('crmWaGen.person.facts') },
    { key: 'messages', label: t('crmWaGen.person.messagesTitle') },
  ];
  return (
    <YStack flex={1} backgroundColor="$background">
      {contact.phone ? (
        <TabBar
          tabs={tabs}
          active={tab}
          onChange={(key) => setTab(key === 'messages' ? 'messages' : 'facts')}
          testID="wa-contact-tab"
        />
      ) : null}
      {tab === 'messages' ? (
        <WaChat
          phone={contact.phone}
          name={name}
          leadId={lead.lead?.id}
          blockedReason={lead.blockedReason}
        />
      ) : (
        <ScrollView contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}>
          <XStack gap="$3" alignItems="center">
            <WaPhoto phone={contact.phone} name={name} />
            <YStack flex={1}>
              <Text fontSize="$7" fontWeight="800" role="heading">
                {name}
              </Text>
              <Text color="$muted">{waPhoneLabel(contact.phone, hidden)}</Text>
            </YStack>
          </XStack>
          <ContactLead contact={contact} lead={lead} onAdded={onAdded} />
          <DuncitUserCard user={contact.duncit_user} />
          <ContactFacts contact={contact} />
        </ScrollView>
      )}
    </YStack>
  );
}

/** One extracted person: who they are, whether they are a lead or on Duncit, and their messages. */
export function WaContactScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'WaContact'>>();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppWhatsappContactDocument,
    { id: params.id },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const contact = data?.waContact ?? null;
  const title = contact
    ? waPersonName(contact, t('crmWa.common.hiddenNumber'))
    : t('crmWaGen.person.facts');
  useLayoutEffect(() => {
    navigation.setOptions({ title });
  }, [navigation, title]);

  if (!contact) {
    const gone = !loading && !error && data ? t('crmWaGen.person.notFound') : null;
    return (
      <YStack flex={1} padding="$4" backgroundColor="$background">
        <StateView loading={loading && !data} error={error ?? gone} onRetry={refetch} />
      </YStack>
    );
  }
  return (
    <ContactBody
      contact={contact}
      onAdded={() => fireAndForget(refetch(), logs.crmApp, 'crm-app/WaContact', 'refetch')}
    />
  );
}
