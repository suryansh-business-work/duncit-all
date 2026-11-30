import { ScrollView, Share } from 'react-native';
import { Text, XStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/mobile/EmptyState';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import type { LeadInsight } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';

const SCOPE = 'crm-app/UserLeadInsight';

interface Props {
  insight: LeadInsight | null;
  busy: boolean;
  error: string | null;
  onAsk: () => void;
  /** Takes the suggested reply into the composer. */
  onUse: (text: string) => void;
}

/** What AI reads out of the messages: what they want, what to do next, and a reply to start from. */
export function InsightTab({ insight, busy, error, onAsk, onUse }: Readonly<Props>) {
  const { t } = useTranslation();
  const parts = insight
    ? [
        { key: 'summary', title: t('crmWaLeads.insight.summary'), text: insight.summary },
        { key: 'intent', title: t('crmWaLeads.insight.intent'), text: insight.intent },
        { key: 'next', title: t('crmWaLeads.insight.nextStep'), text: insight.next_step },
      ]
    : [];
  const reply = insight?.suggested_reply ?? '';
  return (
    <ScrollView contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }} testID="wa-insight">
      {error ? <StatusBox tone="danger" message={error} testID="wa-insight-error" /> : null}
      {insight ? null : (
        <EmptyState
          icon="auto-awesome"
          title={t('crmWaLeads.insight.emptyTitle')}
          body={t('crmWaLeads.insight.emptyBody')}
        />
      )}
      {parts.map((part) => (
        <Card key={part.key} title={part.title}>
          <Text selectable>{part.text || t('crmWaLeads.detail.none')}</Text>
        </Card>
      ))}
      {reply ? (
        <Card title={t('crmWaLeads.insight.reply')}>
          <Text selectable testID="wa-insight-reply">
            {reply}
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            <DuncitButton
              label={t('crmWaLeads.insight.use')}
              onPress={() => onUse(reply)}
              size="sm"
              testID="wa-insight-use"
            />
            <DuncitButton
              label={t('crmApp.wa.shareReply')}
              onPress={() =>
                fireAndForget(Share.share({ message: reply }), logs.crmApp, SCOPE, 'share')
              }
              variant="outline"
              size="sm"
              testID="wa-insight-share"
            />
          </XStack>
        </Card>
      ) : null}
      <DuncitButton
        label={insight ? t('crmWaLeads.insight.again') : t('crmWaLeads.insight.ask')}
        onPress={onAsk}
        variant={insight ? 'outline' : 'solid'}
        loading={busy}
        fullWidth
        testID="wa-insight-ask"
      />
    </ScrollView>
  );
}
