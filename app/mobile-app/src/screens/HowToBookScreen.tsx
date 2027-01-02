import { useState } from 'react';
import { Image } from 'react-native';
import { radii, spacing } from '@duncit/auth-tokens';
import { howToBook, type BookingQuestion } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { Accordion } from '@/components/details/Accordion';
import { BookingSteps } from '@/components/how-to-book/BookingSteps';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { SectionHeader } from '@/components/SectionHeader';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';

const HERO_PHOTO = require('../../assets/home/host.jpg') as number;

/** How a pod is booked, in four steps, then the common questions. mWeb twin: HowToBookPage. */
export function HowToBookScreen() {
  const { t } = useTranslation();
  const [openKey, setOpenKey] = useState<BookingQuestion['key'] | null>(null);
  const guide = howToBook(t);

  return (
    <StackScreen title={t('mweb.howToBook.title')} testID="how-to-book-screen">
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          gap: 20,
          paddingBottom: 48,
        }}
      >
        {/* Decoration: the steps under it say everything. */}
        <YStack width="100%" aspectRatio={16 / 9} borderRadius={radii.xs} overflow="hidden">
          <Image
            testID="how-to-book-hero"
            accessibilityIgnoresInvertColors
            source={HERO_PHOTO}
            resizeMode="cover"
            style={{ width: '100%', height: '100%' }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </YStack>
        <BookingSteps steps={guide.steps} />
        <SectionHeader testID="how-to-book-questions" title={t('mweb.howToBook.questions')} />
        <YStack>
          {guide.questions.map((item) => (
            <Accordion
              key={item.key}
              testID={`how-to-book-${item.key}`}
              title={item.question}
              icon="help-outline"
              open={openKey === item.key}
              onToggle={() => setOpenKey(openKey === item.key ? null : item.key)}
            >
              <Text fontSize={14} lineHeight={20} color="$muted">
                {item.answer}
              </Text>
            </Accordion>
          ))}
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
