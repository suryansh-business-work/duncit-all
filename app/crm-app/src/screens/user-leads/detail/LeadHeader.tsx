import { Text, XStack, YStack } from 'tamagui';
import { waNumberStatusView, waPersonName, waStageView, type CrmTone } from '@duncit/utils';

import { StatusBox } from '@/components/settings-editors/StatusBox';
import { ToneChip } from '@/components/ToneChip';
import { isOptedOut, type LeadDetail } from '@/features/wa-leads/leadRules';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { CodeChip } from '@/screens/wa/CodeChip';
import { WaPhoto } from '@/screens/wa/WaPhoto';

type Fact = { key: string; on: boolean; label: string; tone: CrmTone };

/** Short facts about a lead that are true, each as a chip. */
function factsOf(t: Translate, lead: LeadDetail, onDuncit: boolean, optedOut: boolean): Fact[] {
  const facts: Fact[] = [
    { key: 'duncit', on: onDuncit, label: t('crmWa.field.duncitUser'), tone: 'success' },
    { key: 'business', on: lead.is_business, label: t('crmWa.field.business'), tone: 'info' },
    { key: 'admin', on: lead.is_group_admin, label: t('crmWa.field.groupAdmin'), tone: 'info' },
    { key: 'contact', on: lead.is_my_contact, label: t('crmWa.field.myContact'), tone: 'info' },
    {
      key: 'left',
      on: lead.do_not_campaign,
      label: t('crmWa.field.doNotCampaign'),
      tone: 'warning',
    },
    { key: 'out', on: optedOut, label: t('crmWaLeads.table.optedOut'), tone: 'error' },
  ];
  return facts.filter((fact) => fact.on);
}

/** Who set the do-not-campaign flag, when and why. */
function noCampaignText(t: Translate, lead: LeadDetail): string {
  const line = t('crmWaLeads.detail.noCampaign', {
    vars: {
      by: lead.do_not_campaign_by || t('crmWa.common.unknown'),
      date: lead.do_not_campaign_at
        ? waWhen(t, lead.do_not_campaign_at)
        : t('crmWa.common.unknown'),
    },
  });
  return [line, lead.do_not_campaign_reason].filter(Boolean).join(' ');
}

/** Who the lead is at a glance, and anything that changes how to treat them. */
export function LeadHeader({ lead }: Readonly<{ lead: LeadDetail }>) {
  const { t } = useTranslation();
  const name = waPersonName(lead, t('crmWa.common.hiddenNumber'));
  const optedOut = isOptedOut(lead);
  // The account is looked up as the screen opens; the saved flag may be older than it.
  const onDuncit = Boolean(lead.duncit_user) || lead.is_duncit_user;
  return (
    <YStack gap="$3">
      <XStack gap="$3" alignItems="center">
        <WaPhoto phone={lead.phone} name={name} />
        <YStack flex={1} gap="$1">
          <Text fontSize="$7" fontWeight="800" role="heading">
            {name}
          </Text>
          <Text color="$muted" selectable>{`+${lead.phone}`}</Text>
        </YStack>
      </XStack>
      <XStack gap="$1.5" flexWrap="wrap" testID="wa-lead-chips">
        <CodeChip view={waStageView(lead.stage)} />
        <CodeChip view={waNumberStatusView(lead.number_status)} />
        {factsOf(t, lead, onDuncit, optedOut).map((fact) => (
          <ToneChip key={fact.key} label={fact.label} tone={fact.tone} />
        ))}
      </XStack>
      {optedOut ? (
        <StatusBox
          tone="danger"
          message={t('crmWaLeads.detail.optedOut', {
            vars: { date: waWhen(t, lead.opted_out_at) },
          })}
          testID="wa-opted-out"
        />
      ) : null}
      {onDuncit ? (
        <StatusBox
          tone="info"
          message={t('crmWaLeads.detail.alreadyDuncit', {
            vars: { name: lead.duncit_user?.full_name || name },
          })}
          testID="wa-already-duncit"
        />
      ) : null}
      {lead.do_not_campaign ? (
        <StatusBox tone="warning" message={noCampaignText(t, lead)} testID="wa-no-campaign" />
      ) : null}
    </YStack>
  );
}
