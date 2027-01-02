import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useMarketingAsk } from '@/components/home/useMarketingAsk';
import { AIRY_SPACE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  userId: string;
  onChoose: () => void;
}

/** Asks a member, once, to say yes or no to offers and news. RN twin of mWeb's
 * home-page/MarketingAskBanner. */
export function MarketingAskBanner({ userId, onChoose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { visible, close } = useMarketingAsk(userId);
  if (!visible) return null;

  return (
    <SurfaceCard
      testID="marketing-ask-banner"
      marginHorizontal={AIRY_SPACE.gutter}
      flexDirection="row"
      alignItems="center"
      gap={12}
      paddingHorizontal={16}
      paddingVertical={12}
    >
      <Text flex={1} fontSize={14} fontWeight="600" color="$color">
        {t('privacy.marketing.askTitle')}
      </Text>
      <DuncitButton
        testID="marketing-ask-choose"
        label={t('privacy.marketing.askChoose')}
        onPress={onChoose}
        size="sm"
      />
      <XStack
        testID="marketing-ask-close"
        role="button"
        tabIndex={0}
        aria-label={t('privacy.marketing.askDismiss')}
        onPress={close}
        hitSlop={12}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="close" size={20} color={muted} />
      </XStack>
    </SurfaceCard>
  );
}
