import { memo } from 'react';
import { Text, XStack } from 'tamagui';
import {
  waGroupLabel,
  waNumberStatusView,
  waPersonName,
  waStageView,
  type CrmTone,
} from '@duncit/utils';

import { ToneChip } from '@/components/ToneChip';
import { leadTags } from '@/features/wa-leads/leadRules';
import type { LeadRowData } from '@/features/wa-leads/types';
import { waDay, waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { SelectableRow } from '@/screens/wa/SelectableRow';

const TAGS_SHOWN = 3;
const GROUPS_SHOWN = 2;

interface Props {
  lead: LeadRowData;
  ticked: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

/** The first few values and how many more there are. */
function shortList(t: Translate, values: readonly string[], shown: number): string {
  const rest = values.length - shown;
  const more = rest > 0 ? t('crmWaLeads.table.more', { vars: { count: rest } }) : '';
  return [...values.slice(0, shown), more].filter(Boolean).join(', ');
}

type Flag = { key: string; label: string; tone: CrmTone };

/** Stage first, then what changes how to treat the person. */
function flagsOf(t: Translate, lead: LeadRowData): Flag[] {
  const stage = waStageView(lead.stage);
  const number = waNumberStatusView(lead.number_status);
  const flags: Flag[] = [{ key: 'stage', label: t(stage.labelKey), tone: stage.tone }];
  if (lead.number_status !== 'UNKNOWN')
    flags.push({ key: 'number', label: t(number.labelKey), tone: number.tone });
  if (lead.is_duncit_user)
    flags.push({ key: 'duncit', label: t('crmWa.field.duncitUser'), tone: 'success' });
  if (lead.opted_out_at)
    flags.push({ key: 'out', label: t('crmWaLeads.table.optedOut'), tone: 'error' });
  else if (lead.do_not_campaign)
    flags.push({ key: 'left', label: t('crmWaLeads.table.leftOut'), tone: 'warning' });
  return flags;
}

/** A label before what it names; nothing when there is nothing to name. */
const named = (label: string, value: string): string => (value ? `${label}: ${value}` : '');

/** Who, where and what kind of person, then their tags, groups, messages and since when they are here. */
function detailLines(t: Translate, lead: LeadRowData): { key: string; text: string }[] {
  const tags = leadTags(lead).map((tag) =>
    tag.ai ? `${tag.label} (${t('crmWaLeads.table.byAi')})` : tag.label,
  );
  const groups = lead.source_groups.map((group) => waGroupLabel(group, t));
  const communities = lead.source_communities.map((item) => waGroupLabel(item, t));
  const counts = [
    `${t('crmWa.field.messagesSent')}: ${lead.messages_sent}`,
    `${t('crmWa.field.messagesReceived')}: ${lead.messages_received}`,
    `${t('crmWa.field.groupMessages')}: ${lead.group_messages}`,
  ].join(' · ');
  const last = lead.last_message_at
    ? [lead.last_message_text, waWhen(t, lead.last_message_at)].filter(Boolean).join(' · ')
    : '';
  const received = lead.last_received_at ? waWhen(t, lead.last_received_at) : '';
  const added = lead.imported_at ? waDay(t, lead.imported_at) : '';
  const who = [lead.area, lead.city, lead.country, lead.user_type];
  return [
    { key: 'who', text: who.filter(Boolean).join(' · ') },
    { key: 'tags', text: shortList(t, tags, TAGS_SHOWN) },
    { key: 'groups', text: shortList(t, groups, GROUPS_SHOWN) },
    {
      key: 'communities',
      text: named(t('crmWa.field.community'), shortList(t, communities, GROUPS_SHOWN)),
    },
    { key: 'counts', text: counts },
    { key: 'last', text: last },
    { key: 'received', text: named(t('crmWa.field.lastReceivedAt'), received) },
    { key: 'added', text: named(t('crmWa.field.importedAt'), added) },
  ].filter((line) => line.text);
}

/** One WhatsApp lead of the list. */
function LeadRowImpl({ lead, ticked, onToggle, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const other = lead.push_name && lead.push_name !== lead.name ? lead.push_name : '';
  const shown = lead.name || other;
  return (
    <SelectableRow
      name={waPersonName(lead, t('crmWa.common.hiddenNumber'))}
      ticked={ticked}
      onToggle={() => onToggle(lead.id)}
      onOpen={() => onOpen(lead.id)}
      testID={`user-lead-row-${lead.id}`}
    >
      <Text fontWeight="700" color={shown ? '$color' : '$muted'} numberOfLines={1}>
        {shown || t('crmWaLeads.table.noName')}
      </Text>
      {lead.name && other ? (
        <Text color="$muted" fontSize="$2">
          {t('crmWaLeads.table.waName', { vars: { name: other } })}
        </Text>
      ) : null}
      <Text color="$muted" fontSize="$2">{`+${lead.phone}`}</Text>
      <XStack gap="$1.5" flexWrap="wrap">
        {flagsOf(t, lead).map((flag) => (
          <ToneChip key={flag.key} label={flag.label} tone={flag.tone} />
        ))}
      </XStack>
      {detailLines(t, lead).map((line) => (
        <Text key={line.key} color="$muted" fontSize="$2" numberOfLines={2}>
          {line.text}
        </Text>
      ))}
    </SelectableRow>
  );
}

/** Memoised: ticking one lead redraws only its own card. */
export const LeadRow = memo(LeadRowImpl);
