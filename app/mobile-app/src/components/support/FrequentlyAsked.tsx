import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { FaqItem } from '@/hooks/useLibrary';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface FrequentlyAskedProps {
  faqs: FaqItem[];
  onOpen: (faq: FaqItem) => void;
}

/** "Frequently Asked" — the top questions as rows of one card; a row opens its
 * answer. RN twin of mWeb's FrequentlyAsked. */
export function FrequentlyAsked({ faqs, onOpen }: Readonly<FrequentlyAskedProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  if (faqs.length === 0) return null;
  return (
    <YStack gap={8}>
      <GroupLabel testID="frequently-asked-header" title={t('mweb.supportHub.frequentlyAsked')} />
      <SurfaceCard padding={0} overflow="hidden">
        {faqs.map((faq, index) => (
          <XStack
            key={faq.id}
            testID={`faq-card-${faq.id}`}
            role="button"
            tabIndex={0}
            aria-label={faq.question}
            onPress={() => onOpen(faq)}
            alignItems="center"
            justifyContent="space-between"
            gap={12}
            minHeight={56}
            paddingHorizontal={16}
            paddingVertical={spacing.sm}
            borderTopWidth={index === 0 ? 0 : 1}
            borderTopColor="$borderColor"
            pressStyle={PRESS_STYLE.row}
          >
            <Text flex={1} fontSize={15} fontWeight="600" color="$color" lineHeight={19}>
              {faq.question}
            </Text>
            <MaterialIcons name="expand-more" size={20} color={muted} />
          </XStack>
        ))}
      </SurfaceCard>
    </YStack>
  );
}
