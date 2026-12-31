import { useState, type ReactNode } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { resolveMode, type PartnerStudioMode } from '@duncit/utils';

import { useGoBack } from '@/hooks/useGoBack';
import { useMe } from '@/hooks/useMe';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { PRODUCT_VISIBILITY_FLAG } from '@/hooks/useProductVisibility';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import type { StudioOptionsRoute } from '@/utils/studio-mode';
import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';

import { StudioFrame } from './components/StudioFrame';
import { StudioTitle } from './components/StudioTitle';
import { VenuePicker } from './components/VenuePicker';
import { AccountTab } from './screens/AccountTab';
import { DashboardTab } from './screens/DashboardTab';
import { MoreTab } from './screens/MoreTab';
import { StudioOptionsTab } from './screens/StudioOptionsTab';
import { OrdersTab, PosTab, TablesTab } from './screens/VenueSmartTabs';
import { StudioTabBar } from './tabs/StudioTabBar';
import { tabsFor, type StudioTab } from './tabs/tabs';
import { studioVariantOfMode, type StudioVariant } from './variant/studioVariants';

type TabName = StudioTab['name'];

/** The way back out of the studio, to the screen it was opened from. */
function BackButton({ testID }: Readonly<{ testID: string }>) {
  const goBack = useGoBack();
  const { t } = useTranslation();
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={t('mweb.common.goBack')}
      tabIndex={0}
      hitSlop={4}
      onPress={goBack}
      width={40}
      height={40}
      alignItems="center"
      justifyContent="center"
      borderRadius={20}
      backgroundColor="$surface"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name="arrow-back" size={20} color={color} />
    </XStack>
  );
}

/** One tab's content. */
function tabContent(
  name: TabName,
  studio: StudioVariant,
  mode: PartnerStudioMode,
  onTab: (next: TabName) => void,
): ReactNode {
  switch (name) {
    case 'HomeTab':
      return <DashboardTab studio={studio} />;
    case 'OrdersTab':
      return <OrdersTab />;
    case 'PosTab':
      return <PosTab />;
    case 'TablesTab':
      return <TablesTab />;
    case 'MoreTab':
      return <MoreTab onTab={onTab} />;
    case 'AccountTab':
      return <AccountTab />;
    default:
      return <StudioOptionsTab mode={mode} />;
  }
}

/**
 * A studio inside the Duncit app: the same dashboard, tabs and tab bar as the
 * studio's own app, from the same modules, with a way back to the Duncit app.
 * A tab once opened stays mounted, so what was typed or scrolled is still
 * there. An account without the role, or with an unverified email, gets
 * the Studio tab alone, which is then empty or says why, as before.
 */
export function StudioHome({
  mode,
  testID,
}: Readonly<{ mode: PartnerStudioMode; testID: string }>) {
  const studio = studioVariantOfMode(mode);
  const params = useRoute<RouteProp<RootStackParamList, StudioOptionsRoute>>().params;
  const me = useMe().data?.me;
  const roles = me?.roles ?? [];
  // An unverified email keeps the studio shut: its Studio tab then says why.
  const emailGate = useStudioEmailGate();
  const locked = !!me && emailGate.blocks(mode);
  const products = useFeatureFlag(PRODUCT_VISIBILITY_FLAG);
  const canOpen = !locked && resolveMode(mode, roles, { products }) === mode;
  const layout = tabsFor(studio, useVenueSmartFlags());
  const [picked, setPicked] = useState<TabName>(
    params?.search === '1' || params?.tab === 'studio' ? 'StudioTab' : 'HomeTab',
  );
  const [opened, setOpened] = useState<readonly TabName[]>([picked]);

  const names: readonly TabName[] = canOpen
    ? [...layout.tabs.map((tab) => tab.name), ...layout.hidden]
    : ['StudioTab'];
  // A tab whose feature was switched off while it was open gives way to the first one.
  const first = canOpen ? 'HomeTab' : 'StudioTab';
  const active = names.includes(picked) ? picked : first;
  const open = (next: TabName) => {
    setPicked(next);
    setOpened((prev) => (prev.includes(next) ? prev : [...prev, next]));
  };
  const title = mode === 'VENUE' ? <VenuePicker /> : <StudioTitle studio={studio} />;

  return (
    <YStack flex={1} testID={testID}>
      {names
        .filter((name) => name === active || opened.includes(name))
        .map((name) => (
          <YStack key={name} flex={1} display={name === active ? 'flex' : 'none'}>
            <StudioFrame
              testID={`${testID}-${name}`}
              leading={<BackButton testID={`${testID}-back`} />}
              title={title}
            >
              {tabContent(name, studio, mode, open)}
            </StudioFrame>
          </YStack>
        ))}
      {canOpen ? <StudioTabBar tabs={layout.tabs} active={active} onPress={open} /> : null}
    </YStack>
  );
}
