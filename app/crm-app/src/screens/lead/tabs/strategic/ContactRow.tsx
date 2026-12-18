import { Text, XStack, YStack } from 'tamagui';
import { strategicContactSourceLabel, strategicWebUrl, strategicWhatsappUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { StrategicContactRow } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailRow } from '../parts/DetailRow';
import { LinkText } from '../parts/LinkText';
import { openWeb } from './StrategicLinks';

/** What the CRM can do with one contact, logged on the partner's own lead. */
export interface ContactActions {
  onCall: (contact: StrategicContactRow) => void;
  onAiCall: (contact: StrategicContactRow) => void;
  onEmail: (contact: StrategicContactRow) => void;
}

interface Props {
  contact: StrategicContactRow;
  /** Absent when the partner has no lead to log on. */
  actions: ContactActions | null;
  onCopy: (value: string) => void;
}

interface ButtonDef {
  key: string;
  label: string;
  show: boolean;
  onPress: () => void;
}

/** One person or number, where it came from and what can be done with it. Nothing is sent or dialled by itself. */
export function ContactRow({ contact, actions, onCopy }: Readonly<Props>) {
  const { t } = useTranslation();
  const { phone, email, whatsapp } = contact;
  const verified = contact.whatsapp_verified
    ? t('strategic.contact.whatsappVerified')
    : t('strategic.contact.whatsappUnverified');
  const whatsappUrl = strategicWhatsappUrl(whatsapp);
  const source = strategicWebUrl(contact.source_url);
  const facts = [
    {
      label: t('strategic.contact.person'),
      value: [contact.name, contact.role].filter(Boolean).join(', '),
    },
    { label: t('strategic.contact.phone'), value: phone },
    {
      label: t('strategic.contact.whatsapp'),
      value: whatsapp && `${whatsapp} (${verified})`,
    },
    { label: t('strategic.contact.email'), value: email },
  ].filter((fact) => fact.value !== '');
  const buttons: ButtonDef[] = [
    {
      key: 'call',
      label: t('crm.leadDetail.call'),
      show: Boolean(phone && actions),
      onPress: () => actions?.onCall(contact),
    },
    {
      key: 'ai-call',
      label: t('crm.leadDetail.aiCall'),
      show: Boolean(phone && actions),
      onPress: () => actions?.onAiCall(contact),
    },
    {
      key: 'whatsapp',
      label: t('strategic.contact.openWhatsapp'),
      show: Boolean(whatsappUrl),
      onPress: () => openWeb(whatsappUrl),
    },
    {
      key: 'email',
      label: t('shell.common.email'),
      show: Boolean(email && actions),
      onPress: () => actions?.onEmail(contact),
    },
    {
      key: 'copy-phone',
      label: t('strategic.contact.copyPhone'),
      show: Boolean(phone),
      onPress: () => onCopy(phone),
    },
    {
      key: 'copy-email',
      label: t('strategic.contact.copyEmail'),
      show: Boolean(email),
      onPress: () => onCopy(email),
    },
  ];
  return (
    <YStack gap="$2" paddingBottom="$2" testID="strategic-contact-row">
      {facts.map((fact) => (
        <DetailRow key={fact.label} label={fact.label} value={fact.value} />
      ))}
      <XStack gap="$2" flexWrap="wrap" alignItems="center">
        <Text color="$muted" fontSize="$2">
          {t('strategic.contact.source', {
            vars: { source: strategicContactSourceLabel(t, contact.source) },
          })}
        </Text>
        {source ? <LinkText href={source} label={t('strategic.contact.openSource')} /> : null}
      </XStack>
      <XStack gap="$2" flexWrap="wrap">
        {buttons
          .filter((button) => button.show)
          .map((button) => (
            <DuncitButton
              key={button.key}
              label={button.label}
              size="sm"
              variant="outline"
              onPress={button.onPress}
              testID={`strategic-contact-${button.key}`}
            />
          ))}
      </XStack>
    </YStack>
  );
}
