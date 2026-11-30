import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { waGroupLabel, waPhoneLabel } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { waWhen } from '@/features/wa/when';
import type { ContactDetail } from '@/features/whatsapp-generator/types';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { FactRow } from '@/screens/wa/FactRow';

/** Chips shown before "more": a person in hundreds of groups should not fill the screen. */
const CHIPS_SHOWN = 12;

interface RefItem {
  jid: string;
  name: string;
  community_name?: string | null;
  is_admin?: boolean;
}

/** Every group or community of the person, an admin's groups marked. */
function RefCard({ title, refs }: Readonly<{ title: string; refs: readonly RefItem[] }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rest = refs.length - CHIPS_SHOWN;
  const shown = open ? refs : refs.slice(0, CHIPS_SHOWN);
  const label = (ref: RefItem) =>
    ref.is_admin
      ? `${waGroupLabel(ref, t)} (${t('crmWaGen.common.groupAdmin')})`
      : waGroupLabel(ref, t);
  return (
    <Card title={title}>
      {refs.length === 0 ? <Text color="$muted">{t('crmWaGen.common.none')}</Text> : null}
      <XStack flexWrap="wrap" gap="$2">
        {shown.map((ref) => (
          <ToneChip key={ref.jid} label={label(ref)} tone={ref.is_admin ? 'info' : 'default'} />
        ))}
      </XStack>
      {rest > 0 ? (
        <DuncitButton
          label={
            open ? t('crmWaGen.common.fewer') : t('crmWaGen.common.more', { vars: { count: rest } })
          }
          onPress={() => setOpen((value) => !value)}
          variant="ghost"
          size="sm"
        />
      ) : null}
    </Card>
  );
}

function flagWords(t: Translate, contact: ContactDetail): string {
  return [
    contact.is_business ? t('crmWaGen.person.business') : t('crmWaGen.person.personal'),
    contact.is_my_contact ? t('crmWaGen.person.saved') : '',
    contact.is_blocked ? t('crmWaGen.person.blocked') : '',
    contact.admin_of > 0 ? t('crmWaGen.person.adminOf', { count: contact.admin_of }) : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** Label and value of every fact the gateway gave. */
function factRows(t: Translate, contact: ContactDetail): [string, string | null | undefined][] {
  const last = contact.last_message_at
    ? [contact.last_message_text, waWhen(t, contact.last_message_at)].filter(Boolean).join(' · ')
    : null;
  return [
    [t('crmWaGen.users.colPhone'), waPhoneLabel(contact.phone, t('crmWa.common.hiddenNumber'))],
    [t('crmWaGen.person.savedName'), contact.name],
    [t('crmWaGen.person.whatsappName'), contact.push_name],
    [t('crmWaGen.person.shortName'), contact.short_name],
    [t('crmWaGen.person.verifiedName'), contact.verified_name],
    [t('crmWaGen.person.country'), contact.country],
    [t('crmWaGen.person.flags'), flagWords(t, contact)],
    [t('crmWaGen.person.messages'), String(contact.messages_count)],
    [t('crmWaGen.person.lastMessage'), last],
    [
      t('crmWaGen.person.account'),
      contact.source_account ? waPhoneLabel(contact.source_account, '') : null,
    ],
    [t('crmWaGen.person.extracted'), waWhen(t, contact.extracted_at)],
  ];
}

/** Everything WhatsApp showed about one person, with all their groups and communities. */
export function ContactFacts({ contact }: Readonly<{ contact: ContactDetail }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$3">
      <Card title={t('crmWaGen.person.facts')}>
        {factRows(t, contact).map(([label, value]) => (
          <FactRow key={label} label={label} value={value} />
        ))}
      </Card>
      <RefCard
        title={t('crmWaGen.person.groups', { count: contact.groups.length })}
        refs={contact.groups}
      />
      <RefCard
        title={t('crmWaGen.person.communities', { count: contact.communities.length })}
        refs={contact.communities}
      />
    </YStack>
  );
}
