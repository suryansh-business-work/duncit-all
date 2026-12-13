import { Linking } from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import type { StudioOptionItem } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { StudioOptionRow } from '@/components/studio-options/StudioOptionRow';
import {
  STUDIO_OPTION_ICON,
  studioOptionTarget,
} from '@/components/studio-options/studioOptionTarget';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import { linkOptionsOf } from '@studio/navigation/linking';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import type { StudioVariant } from '@studio/variant/studioVariants';

import { quickActions } from './QuickActions';

/**
 * Gig Jobs' home, below the greeting: one line on what the app is for and its
 * three ways in — find gigs, post one, your gigs — each a row saying what it
 * does, opening the member app's own Gig Jobs screen.
 */
export function GigDashboardBody({ studio }: Readonly<{ studio: StudioVariant }>) {
  const { t } = useStudioCopy();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  // Where the member Studio menu sends an option: its screen, pushed so Back
  // returns here, or the Partner console for one the app has no screen for.
  const open = (item: StudioOptionItem) => {
    const target = studioOptionTarget(item);
    if (target.kind === 'route') navigation.dispatch(StackActions.push(target.route));
    else fireAndForget(Linking.openURL(target.url));
  };
  return (
    <>
      <Text testID="gig-dashboard-lead" fontSize={15} color="$muted">
        {t('studioApp.dashboard.gigsLead')}
      </Text>
      <SurfaceCard padding={0} overflow="hidden">
        <YStack>
          {quickActions(linkOptionsOf(studio), studio.quickActions).map((item) => (
            <StudioOptionRow
              key={item.key}
              testID={`quick-action-${item.key}`}
              icon={STUDIO_OPTION_ICON[item.icon]}
              title={t(item.labelKey)}
              hint={t(item.hintKey)}
              onPress={() => open(item)}
            />
          ))}
        </YStack>
      </SurfaceCard>
    </>
  );
}
