import { memo } from 'react';
import { Text, XStack } from 'tamagui';
import { waGroupLabel, waPersonName, waPhoneLabel, type CrmTone } from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import type { ContactRowData } from '@/features/whatsapp-generator/types';
import { waDay, waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { SelectableRow } from '@/screens/wa/SelectableRow';

const GROUPS_SHOWN = 2;

interface Props {
  row: ContactRowData;
  /** The linked accounts that know them, in words. */
  accounts: string;
  ticked: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

/** The WhatsApp and verified names, when they add something. */
function otherNames(t: Translate, row: ContactRowData): string[] {
  const extra: string[] = [];
  if (row.push_name && row.push_name !== row.display_name)
    extra.push(t('crmWaGen.users.onWhatsapp', { vars: { name: row.push_name } }));
  if (row.verified_name && row.verified_name !== row.display_name)
    extra.push(t('crmWaGen.users.verified', { vars: { name: row.verified_name } }));
  return extra;
}

/** The first groups, an admin's marked, and how many more. */
function groupsLine(t: Translate, row: ContactRowData): string {
  const shown = row.groups.slice(0, GROUPS_SHOWN).map((group) => {
    const name = waGroupLabel(group, t);
    return group.is_admin ? `${name} (${t('crmWaGen.common.groupAdmin')})` : name;
  });
  const rest = row.groups.length - shown.length;
  return [...shown, rest > 0 ? t('crmWaGen.common.more', { vars: { count: rest } }) : '']
    .filter(Boolean)
    .join(', ');
}

/** Their communities, how much is known of them, and since when. */
function factLines(t: Translate, row: ContactRowData): string[] {
  const communities = row.communities.map((item) => item.name || item.jid).join(', ');
  const counts = [
    `${t('crmWaGen.users.colGroupsCount')}: ${row.groups_count}`,
    `${t('crmWaGen.users.colMessages')}: ${row.messages_count}`,
  ];
  const lines = [counts.join(' · ')];
  if (communities) lines.unshift(`${t('crmWaGen.users.colCommunities')}: ${communities}`);
  if (row.extracted_at)
    lines.push(`${t('crmWaGen.users.colExtracted')}: ${waDay(t, row.extracted_at)}`);
  return lines;
}

type Flag = { key: string; label: string; tone: CrmTone };

function flagsOf(t: Translate, row: ContactRowData): Flag[] {
  const duncitName = row.duncit_user?.full_name;
  const all: (Flag & { on: boolean })[] = [
    { key: 'lead', on: row.is_lead, label: t('crmWaGen.users.isLead'), tone: 'success' },
    {
      key: 'duncit',
      on: row.is_duncit_user,
      label: duncitName
        ? t('crmWaGen.users.onDuncitAs', { vars: { name: duncitName } })
        : t('crmWaGen.users.onDuncit'),
      tone: 'success',
    },
    { key: 'business', on: row.is_business, label: t('crmWaGen.users.colBusiness'), tone: 'info' },
    { key: 'saved', on: row.is_my_contact, label: t('crmWaGen.users.colSaved'), tone: 'info' },
    { key: 'blocked', on: row.is_blocked, label: t('crmWaGen.users.colBlocked'), tone: 'error' },
    {
      key: 'admin',
      on: row.admin_of > 0,
      label: t('crmWaGen.person.adminOf', { count: row.admin_of }),
      tone: 'default',
    },
  ];
  return all.filter((flag) => flag.on);
}

/** One person: their names and number, groups, what is known about them, and their last message. */
function ContactRowImpl({ row, accounts, ticked, onToggle, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const hidden = t('crmWa.common.hiddenNumber');
  const groups = groupsLine(t, row);
  return (
    <SelectableRow
      name={waPersonName(row, hidden)}
      ticked={ticked}
      onToggle={() => onToggle(row.id)}
      onOpen={() => onOpen(row.id)}
      testID={`wa-contact-${row.id}`}
    >
      <Text fontWeight="700" color={row.display_name ? '$color' : '$muted'} numberOfLines={1}>
        {row.display_name || t('crmWaGen.users.noName')}
      </Text>
      {otherNames(t, row).map((line) => (
        <Text key={line} color="$muted" fontSize="$2">
          {line}
        </Text>
      ))}
      <Text color="$muted" fontSize="$2">
        {[waPhoneLabel(row.phone, hidden), row.country].filter(Boolean).join(' · ')}
      </Text>
      {groups ? (
        <Text fontSize="$2" numberOfLines={2}>
          {groups}
        </Text>
      ) : null}
      {accounts ? (
        <Text color="$muted" fontSize="$2">
          {`${t('crmWaGen.accounts.column')}: ${accounts}`}
        </Text>
      ) : null}
      {factLines(t, row).map((line) => (
        <Text key={line} color="$muted" fontSize="$2" numberOfLines={2}>
          {line}
        </Text>
      ))}
      <XStack gap="$1.5" flexWrap="wrap">
        {flagsOf(t, row).map((flag) => (
          <ToneChip key={flag.key} label={flag.label} tone={flag.tone} />
        ))}
      </XStack>
      {row.last_message_at ? (
        <Text color="$muted" fontSize="$2" numberOfLines={2}>
          {[row.last_message_text, waWhen(t, row.last_message_at)].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
    </SelectableRow>
  );
}

/** Memoised: ticking one person redraws only their own card. */
export const ContactRow = memo(ContactRowImpl);
