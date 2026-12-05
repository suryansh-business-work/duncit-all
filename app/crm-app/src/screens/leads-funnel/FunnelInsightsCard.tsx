import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import { PRIORITY_KEY } from '@/features/leads-funnel/stageCopy';
import type { FunnelInsight } from '@/features/leads-funnel/useFunnelInsights';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { StageBadge } from './StageBadge';

const PRIORITY_TONE = { HIGH: 'ERROR', MEDIUM: 'WARNING', LOW: 'INFO' } as const;

interface Props {
  insight: FunnelInsight | null;
  loading: boolean;
  error: string | null;
  onAsk: () => Promise<void>;
}

/** What the AI made of the funnel: summary, bottleneck, next actions by priority, risks. */
function InsightBody({ insight }: Readonly<{ insight: FunnelInsight }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$3" testID="funnel-insight">
      <YStack gap="$1">
        <Text fontWeight="700" role="heading">
          {t('crmFunnel.ai.summary')}
        </Text>
        <Text>{insight.summary}</Text>
      </YStack>
      {insight.bottleneck ? (
        <Text fontWeight="600" testID="funnel-insight-bottleneck">
          {t('crmFunnel.ai.bottleneck', { vars: { stage: insight.bottleneck } })}
        </Text>
      ) : null}
      {insight.actions.length > 0 ? (
        <YStack gap="$2">
          <Text fontWeight="700" role="heading">
            {t('crmFunnel.ai.actions')}
          </Text>
          {insight.actions.map((action, i) => (
            <YStack key={`${action.title}-${i}`} gap="$1" testID={`funnel-action-${i}`}>
              <XStack gap="$2" alignItems="center" flexWrap="wrap">
                <StageBadge
                  label={t(PRIORITY_KEY[action.priority])}
                  tone={PRIORITY_TONE[action.priority]}
                />
                <Text fontWeight="600" flexShrink={1}>
                  {action.title}
                </Text>
              </XStack>
              <Text color="$muted">{action.detail}</Text>
            </YStack>
          ))}
        </YStack>
      ) : null}
      {insight.risks.length > 0 ? (
        <YStack gap="$1">
          <Text fontWeight="700" role="heading">
            {t('crmFunnel.ai.risks')}
          </Text>
          {insight.risks.map((risk, i) => (
            <Text key={`${risk}-${i}`} testID={`funnel-risk-${i}`}>
              {risk}
            </Text>
          ))}
        </YStack>
      ) : null}
      <Text color="$muted" fontSize="$2">
        {t('crmFunnel.ai.generated', { vars: { time: displayDateTime(insight.generated_at) } })}
      </Text>
    </YStack>
  );
}

/**
 * The funnel's AI insights, asked for on demand: the AI reads only these
 * numbers. Loading says so, a failure says so with the server's reason, and
 * every answer carries the "AI can be wrong" line.
 */
export function FunnelInsightsCard({ insight, loading, error, onAsk }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ask = () => fireAndForget(onAsk(), logs.crmApp, 'crm-app/LeadsFunnel', 'insights');
  return (
    <Card title={t('crmFunnel.ai.title')} testID="funnel-ai">
      <Text color="$muted">{t('crmFunnel.ai.intro')}</Text>
      {loading ? (
        <XStack gap="$2" alignItems="center" role="progressbar" testID="funnel-ai-loading">
          <Spinner color="$accentText" />
          <Text color="$muted">{t('crmFunnel.ai.loading')}</Text>
        </XStack>
      ) : null}
      {error ? <StatusBox tone="danger" message={error} testID="funnel-ai-error" /> : null}
      {insight ? <InsightBody insight={insight} /> : null}
      {insight || error ? (
        <Text color="$muted" fontSize="$2">
          {t('crmFunnel.ai.disclaimer')}
        </Text>
      ) : null}
      {loading ? null : (
        <DuncitButton
          label={insight || error ? t('crmFunnel.ai.again') : t('crmFunnel.ai.ask')}
          variant={insight ? 'outline' : 'solid'}
          onPress={ask}
          icon={
            <MaterialIcons
              name="auto-awesome"
              size={MOBILE.iconSm}
              color={insight ? theme.accentText?.val : theme.onPrimary?.val}
            />
          }
          testID="funnel-ai-ask"
        />
      )}
    </Card>
  );
}
