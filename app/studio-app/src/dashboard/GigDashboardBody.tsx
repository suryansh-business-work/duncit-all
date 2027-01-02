import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { studioQuickActions, type StudioOptionItem } from '@duncit/utils';

import { RiseItem } from '@/animations/RiseItem';
import { SurfaceCard } from '@/components/SurfaceCard';
import { StudioOptionRow } from '@/components/studio-options/StudioOptionRow';
import { STUDIO_OPTION_ICON, studioRoute } from '@/components/studio-options/studioOptionTarget';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import { linkOptionsOf } from '@studio/navigation/linking';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import type { StudioVariant } from '@/studio/variant/studioVariants';

/**
 * Gig Jobs' home, below the greeting: one line on what the app is for and its
 * three ways in — find gigs, post one, your gigs — each a row saying what it
 * does, opening the member app's own Gig Jobs screen.
 */
export function GigDashboardBody({ studio }: Readonly<{ studio: StudioVariant }>) {
  const { t } = useStudioCopy();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  // The option's own screen, pushed so Back returns here.
  const open = (item: StudioOptionItem) =>
    navigation.dispatch(StackActions.push(studioRoute(item.route)));
  return (
    <>
      <Text testID="gig-dashboard-lead" fontSize={15} color="$muted">
        {t('studioApp.dashboard.gigsLead')}
      </Text>
      <SurfaceCard padding={0} overflow="hidden">
        <YStack>
          {studioQuickActions(linkOptionsOf(studio), studio.quickActions).map((item, index) => (
            <RiseItem key={item.key} index={index}>
              <YStack
                paddingVertical={spacing.sm}
                borderTopWidth={index === 0 ? 0 : 1}
                borderColor="$borderColor"
              >
                <StudioOptionRow
                  testID={`quick-action-${item.key}`}
                  icon={STUDIO_OPTION_ICON[item.icon]}
                  title={t(item.labelKey)}
                  hint={t(item.hintKey)}
                  onPress={() => open(item)}
                />
              </YStack>
            </RiseItem>
          ))}
        </YStack>
      </SurfaceCard>
    </>
  );
}
