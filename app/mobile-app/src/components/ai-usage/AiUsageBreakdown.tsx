import { Text, XStack } from 'tamagui';
import { aiTopLines, aiUsageLineText, type AiUsageLine, type MyAiUsageView } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

function Lines({ title, lines }: Readonly<{ title: string; lines: readonly AiUsageLine[] }>) {
  const { t } = useTranslation();
  if (lines.length === 0) return null;
  return (
    <SurfaceCard gap={8}>
      <Text fontSize={15} fontWeight="600" color="$color">
        {title}
      </Text>
      {lines.map((line) => (
        <XStack key={line.key} gap={12} justifyContent="space-between">
          <Text flex={1} fontSize={13} color="$color">
            {line.name}
          </Text>
          <Text fontSize={13} color="$muted">
            {aiUsageLineText(line, t)}
          </Text>
        </XStack>
      ))}
    </SurfaceCard>
  );
}

/** What the usage went on: features, apps and devices, the biggest few of each. */
export function AiUsageBreakdown({ usage }: Readonly<{ usage: MyAiUsageView }>) {
  const { t } = useTranslation();
  const features = aiTopLines(usage.by_feature);
  if (features.length === 0) {
    return (
      <Text testID="ai-usage-empty" fontSize={14} color="$muted">
        {t('aiLimits.page.empty')}
      </Text>
    );
  }
  return (
    <>
      <Lines title={t('aiLimits.page.byFeature')} lines={features} />
      <Lines title={t('aiLimits.page.byApp')} lines={aiTopLines(usage.by_app)} />
      <Lines title={t('aiLimits.page.byDevice')} lines={aiTopLines(usage.by_device)} />
    </>
  );
}
