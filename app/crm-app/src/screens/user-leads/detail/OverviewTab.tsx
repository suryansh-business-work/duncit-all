import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { waGroupLabel } from '@duncit/utils';

import { Card } from '@/components/Card';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { leadTags, type LeadDetail } from '@/features/wa-leads/leadRules';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { DuncitUserCard } from '@/screens/wa/DuncitUserCard';
import { FactRow } from '@/screens/wa/FactRow';
import { LeadHeader } from './LeadHeader';
import { NumberCheck } from './NumberCheck';

interface Props {
  lead: LeadDetail;
  /** Call, WhatsApp, Edit and Delete. */
  actions: ReactNode;
  onChanged: () => void;
}

function Chips({
  title,
  items,
}: Readonly<{ title: string; items: readonly { key: string; label: string; ai?: boolean }[] }>) {
  const { t } = useTranslation();
  return (
    <Card title={title}>
      {items.length === 0 ? <Text color="$muted">{t('crmWaLeads.detail.none')}</Text> : null}
      <XStack flexWrap="wrap" gap="$2">
        {items.map((item) => (
          <ToneChip
            key={item.key}
            label={item.ai ? `${item.label} (${t('crmWaLeads.table.byAi')})` : item.label}
            tone={item.ai ? 'info' : 'default'}
          />
        ))}
      </XStack>
    </Card>
  );
}

const sources = (
  refs: readonly { jid: string; name: string; community_name?: string | null }[],
  t: Translate,
) => refs.map((ref) => ({ key: ref.jid, label: waGroupLabel(ref, t) }));

function PersonCard({ lead, onChanged }: Readonly<Omit<Props, 'actions'>>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmWaLeads.detail.person')}>
      <FactRow label={t('crmWa.field.pushName')} value={lead.push_name} />
      <FactRow label={t('crmWa.field.userType')} value={lead.user_type} />
      <FactRow label={t('crmWa.field.language')} value={lead.language} />
      <FactRow label={t('crmWa.field.city')} value={lead.city} />
      <FactRow label={t('crmWa.field.area')} value={lead.area} />
      <FactRow label={t('crmWa.field.state')} value={lead.state} />
      <FactRow label={t('crmWa.field.country')} value={lead.country} />
      <FactRow
        label={t('crmWa.field.account')}
        value={lead.source_account ? `+${lead.source_account}` : null}
      />
      <FactRow label={t('crmWa.field.importedAt')} value={waWhen(t, lead.imported_at)} />
      <FactRow label={t('crmWaLeads.detail.checkedAt')} value={waWhen(t, lead.number_checked_at)} />
      <NumberCheck lead={lead} onChecked={onChanged} />
    </Card>
  );
}

function MessagesCard({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmWaLeads.detail.messages')}>
      <FactRow label={t('crmWa.field.messagesSent')} value={String(lead.messages_sent)} />
      <FactRow label={t('crmWa.field.messagesReceived')} value={String(lead.messages_received)} />
      <FactRow label={t('crmWa.field.groupMessages')} value={String(lead.group_messages)} />
      <FactRow
        label={t('crmWa.field.hasReplied')}
        value={lead.has_replied ? t('crmWa.common.yes') : t('crmWa.common.no')}
      />
      <FactRow label={t('crmWa.field.lastSentAt')} value={waWhen(t, lead.last_sent_at)} />
      <FactRow label={t('crmWa.field.lastReceivedAt')} value={waWhen(t, lead.last_received_at)} />
      <FactRow label={t('crmWa.field.lastMessageAt')} value={waWhen(t, lead.last_message_at)} />
      <FactRow label={t('crmWa.field.lastMessage')} value={lead.last_message_text} />
    </Card>
  );
}

function AiCard({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crmWa.field.aiSummary')}>
      <Text>{lead.ai_summary || t('crmWaLeads.detail.notTagged')}</Text>
      {lead.ai_tagged_at ? (
        <Text color="$muted" fontSize="$2">
          {t('crmWaLeads.detail.aiMeta', {
            vars: {
              percent: Math.round(lead.ai_confidence * 100),
              date: waWhen(t, lead.ai_tagged_at),
            },
          })}
        </Text>
      ) : null}
    </Card>
  );
}

/** Everything known about a lead: who and where, tags, sources, messages, and their Duncit account. */
export function OverviewTab({ lead, actions, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ScrollView contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }} testID="wa-overview">
      <LeadHeader lead={lead} />
      {actions}
      <DuncitUserCard user={lead.duncit_user} />
      <PersonCard lead={lead} onChanged={onChanged} />
      <Chips title={t('crmWa.field.tags')} items={leadTags(lead)} />
      <AiCard lead={lead} />
      {lead.notes ? (
        <Card title={t('crmWa.field.notes')}>
          <Text selectable>{lead.notes}</Text>
        </Card>
      ) : null}
      <MessagesCard lead={lead} />
      <YStack gap="$3">
        <Chips
          title={t('crmWaLeads.detail.groups', { vars: { total: lead.source_groups.length } })}
          items={sources(lead.source_groups, t)}
        />
        <Chips
          title={t('crmWaLeads.detail.communities', {
            vars: { total: lead.source_communities.length },
          })}
          items={sources(lead.source_communities, t)}
        />
      </YStack>
    </ScrollView>
  );
}
