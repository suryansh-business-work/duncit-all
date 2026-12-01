import { useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { crmWhatsappDigits } from '@duncit/utils';

import { ActionSheet } from '@/components/ActionSheet';
import { ActionBar } from '@/components/mobile/ActionBar';
import { QuickAction } from '@/components/mobile/QuickAction';
import type { CallLead } from '@/features/calls/callLine';
import type { LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { AiCallSheet } from '@/screens/call/AiCallSheet';
import { whatsappUrl } from '@/services/dialer';
import type { CardLead } from '../overview/overviewTypes';
import { EmailComposeModal, type ComposeTarget } from './EmailComposeModal';
import { actionLabel, missingDetails } from './missingDetails';
import { ResultNote } from './ResultNote';

interface Props {
  kind: LeadKind;
  id: string;
  name: string;
  lead: CardLead;
  /** The lead's values by slug (venue and host leads), for the composer's templates. */
  leadValues?: Readonly<Record<string, string>>;
  onAddNote: () => void;
  onAddReminder: () => void;
}

/**
 * The lead page's bar pinned under the thumb, on every tab: Call (the portal's
 * menu: Call on the CRM call line, or AI Call), WhatsApp, Email (the composer)
 * for the primary contact, then Note (a manual log) and Follow-up (a reminder). A
 * contact action is off when the contact has no such detail, and a line over
 * the bar says which (the portal's tooltips).
 */
export function LeadContactActions({
  kind,
  id,
  name,
  lead,
  leadValues,
  onAddNote,
  onAddReminder,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [composing, setComposing] = useState<ComposeTarget | null>(null);
  const [result, setResult] = useState<{ message: string; ok: boolean } | null>(null);
  const [callOptions, setCallOptions] = useState(false);
  const [aiCall, setAiCall] = useState<CallLead | null>(null);
  const primary = lead.contacts[0];
  const mobile = primary?.mobile_number ?? '';
  const email = primary?.email ?? '';
  const waDigits = crmWhatsappDigits(primary?.whatsapp_number, mobile);
  const callLabel = t('crm.leadDetail.call');
  const whatsappLabel = t('crm.leadDetail.whatsapp');
  const emailLabel = t('shell.common.email');
  const missing = missingDetails({ mobile, waDigits, email }, t);
  const reasons = [missing.phone, missing.whatsapp, missing.email].filter(Boolean);
  // Each action refuses on its own without its detail, not only through the disabled button.
  const call = () => {
    if (mobile) setCallOptions(true);
  };
  const openWhatsapp = () => {
    if (!waDigits) return;
    fireAndForget(
      Linking.openURL(whatsappUrl(waDigits)),
      logs.crmApp,
      'crm-app/LeadContactActions',
      'whatsapp',
    );
  };
  const compose = () => {
    if (!email) return;
    setResult(null);
    setComposing({ displayName: name, email });
  };

  return (
    <YStack>
      {result ? (
        <YStack paddingHorizontal="$4" paddingBottom="$2">
          <ResultNote result={result} />
        </YStack>
      ) : null}
      {reasons.length > 0 ? (
        <Text
          color="$muted"
          fontSize="$2"
          paddingHorizontal="$4"
          paddingVertical="$1"
          testID="lead-actions-missing"
        >
          {reasons.join(' · ')}
        </Text>
      ) : null}
      <ActionBar testID="lead-contact-actions">
        <QuickAction
          icon={{ name: 'phone' }}
          label={callLabel}
          accessibilityLabel={actionLabel(
            callLabel,
            missing.phone,
            t('crm.leadDetail.callNumber', { vars: { number: mobile } }),
          )}
          onPress={call}
          disabled={!mobile}
          testID="lead-action-call"
        />
        <QuickAction
          icon={{ set: 'community', name: 'whatsapp' }}
          label={whatsappLabel}
          accessibilityLabel={actionLabel(whatsappLabel, missing.whatsapp)}
          onPress={openWhatsapp}
          disabled={!waDigits}
          testID="lead-action-whatsapp"
        />
        <QuickAction
          icon={{ name: 'email' }}
          label={emailLabel}
          accessibilityLabel={actionLabel(
            emailLabel,
            missing.email,
            t('crm.leadDetail.emailAddress', { vars: { email } }),
          )}
          onPress={compose}
          disabled={!email}
          testID="lead-action-email"
        />
        <QuickAction
          icon={{ name: 'note-add' }}
          label={t('crmApp.mobile.note')}
          onPress={onAddNote}
          testID="lead-add-note"
        />
        <QuickAction
          icon={{ name: 'alarm-add' }}
          label={t('crmApp.mobile.followUp')}
          onPress={onAddReminder}
          testID="lead-add-reminder"
        />
      </ActionBar>
      <ActionSheet
        open={callOptions}
        title={t('crm.leadDetail.callNumber', { vars: { number: mobile } })}
        actions={[
          {
            key: 'call',
            label: callLabel,
            icon: 'phone',
            onPress: () =>
              navigation.navigate('Call', {
                kind,
                id,
                to: mobile,
                leadName: name,
                contactName: name,
              }),
          },
          {
            key: 'ai',
            label: t('crm.leadDetail.aiCall'),
            icon: 'smart-toy',
            onPress: () =>
              setAiCall({ to: mobile, kind, leadId: id, leadName: name, contactName: name }),
          },
        ]}
        onClose={() => setCallOptions(false)}
        testID="lead-call-options"
      />
      <AiCallSheet lead={aiCall} onClose={() => setAiCall(null)} />
      <EmailComposeModal
        kind={kind}
        id={id}
        target={composing}
        leadValues={leadValues}
        onClose={() => setComposing(null)}
        onResult={(message, ok) => setResult({ message, ok })}
      />
    </YStack>
  );
}
