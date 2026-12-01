import { Text, XStack, YStack } from 'tamagui';
import { tutorialInsightFigures } from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

/** One video's numbers. mWeb twin: LearningInsightsDialog. */
export function TutorialInsightsSheet({
  item,
  onClose,
}: Readonly<{ item: TutorialItem | null; onClose: () => void }>) {
  const { t } = useTranslation();
  return (
    <DuncitDialog
      open={item !== null}
      onClose={onClose}
      testID="tutorial-insights"
      title={t('mweb.tutorials.insightsTitle')}
      subtitle={item?.title}
      closeLabel={t('mweb.tutorials.menuClose')}
    >
      <XStack flexWrap="wrap" gap={10}>
        {(item ? tutorialInsightFigures(item) : []).map((figure) => (
          <YStack
            key={figure.key}
            testID={`tutorial-insight-${figure.key}`}
            aria-label={`${t(figure.labelKey)}, ${figure.value}`}
            width="30%"
            flexGrow={1}
            alignItems="center"
            gap={2}
            padding={12}
            borderRadius={16}
            backgroundColor="$soft"
          >
            <Text fontSize={20} fontWeight="700" color="$color">
              {figure.value}
            </Text>
            <Text fontSize={12} color="$muted" textAlign="center">
              {t(figure.labelKey)}
            </Text>
          </YStack>
        ))}
      </XStack>
    </DuncitDialog>
  );
}
