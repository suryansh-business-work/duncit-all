import { useMemo } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, YStack } from 'tamagui';
import {
  STUDIO_OPTIONS_ENTRY,
  heldStudioModes,
  studioOptionsFor,
  type PartnerStudioMode,
} from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { SelectedVenueBar } from '@/components/studio-options/SelectedVenueBar';
import { StudioEmailGateNotice } from '@/components/studio-options/StudioEmailGateNotice';
import { StudioOptionsList } from '@/components/studio-options/StudioOptionsList';
import { StudioRoleSwitcher } from '@/components/studio-options/StudioRoleSwitcher';
import { StudioSearchField } from '@/components/studio-options/StudioSearchField';
import { StudioAppCard } from '@/components/StudioAppCard';
import { useFeatureFlag, usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useMe } from '@/hooks/useMe';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useStudioMenu } from '@/hooks/useStudioMenu';
import { PRODUCT_VISIBILITY_FLAG } from '@/hooks/useProductVisibility';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { STUDIO_ROUTE, type StudioOptionsRoute, type StudioSwitchRoute } from '@/utils/studio-mode';

/** Venue Options opens with the venue every option below will be about. */
function VenueOptionsPicker() {
  const { venues, venue, selectVenue, isLoading, error } = useMyVenues();
  return (
    <SelectedVenueBar
      venues={venues}
      venue={venue}
      onSelect={selectVenue}
      isLoading={isLoading}
      error={error}
    />
  );
}

/**
 * The Studio — the screen the sidebar's one "Studio" entry and a role switch
 * both open: the role's options under the same groups, in the same order, as
 * the Partner app's sidebar and mWeb (@duncit/utils studio-options), with one
 * search over every studio held. A partner with more than one role switches between them at
 * the top, and the options below swap to the chosen role's. Options are dropped
 * once the role is gone, and Auto Pods while its flag is off.
 */
function StudioOptionsScreen({
  mode,
  testID,
}: Readonly<{ mode: PartnerStudioMode; testID: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  // Every Studio route is a param-less screen; RN v7's distributive `replace`
  // needs the narrower signature spelled out (as `navigate` does elsewhere).
  const replace: (screen: StudioSwitchRoute) => void = navigation.replace;
  // `search: '1'`: opened from the header's search icon, so the search box takes the focus.
  const focusSearch =
    useRoute<RouteProp<RootStackParamList, StudioOptionsRoute>>().params?.search === '1';
  const { data, isLoading } = useMe();
  const autoPods = useFeatureFlag('auto_pods');
  const products = useFeatureFlag(PRODUCT_VISIBILITY_FLAG);
  const setStudioMode = useStudioModeStore((s) => s.setMode);
  const meRoles = data?.me?.roles;
  const roles = useMemo(() => meRoles ?? [], [meRoles]);
  const appFlags = usePublicFeatureFlags();
  const items = studioOptionsFor(mode, roles, { autoPods, appFlags });
  // The roles the switcher offers — the same list the role switch offers.
  const held = useMemo(() => heldStudioModes(roles, { products }), [roles, products]);
  const menu = useStudioMenu(mode, roles, held, autoPods);
  // Switching here is a role switch like any other: the role is remembered,
  // and the route changes with it so a deep link and a restored stack keep it.
  // It REPLACES this screen — Back leaves the Studio instead of stepping back
  // through every role that was looked at.
  // A Host, Venue or Club Admin tab on an unverified email explains the gate
  // instead, so a role that cannot be opened is never remembered.
  const emailGate = useStudioEmailGate();
  const switchRole = (next: PartnerStudioMode) =>
    emailGate.guard(next, () => {
      setStudioMode(next);
      replace(STUDIO_ROUTE[next]);
    });
  // Reached by a link or a remembered role: the options stay hidden behind the
  // same "verify your email first" message the entries show. An account still
  // loading is not yet "unverified".
  const locked = !!data?.me && emailGate.blocks(mode);

  return (
    <StackScreen title={t(STUDIO_OPTIONS_ENTRY[mode].labelKey)} testID={testID}>
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      >
        <YStack gap={16}>
          <StudioRoleSwitcher modes={held} value={mode} onChange={switchRole} />
          {locked ? null : (
            <StudioSearchField
              value={menu.query}
              onChange={menu.setQuery}
              autoFocus={focusSearch}
            />
          )}
          {mode === 'VENUE' && !locked && !menu.searching ? <VenueOptionsPicker /> : null}
          {isLoading && items.length === 0 ? (
            <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
          ) : null}
          {locked ? (
            <StudioEmailGateNotice onVerify={emailGate.verifyEmail} />
          ) : (
            <StudioOptionsList
              mode={mode}
              sections={menu.sections}
              results={menu.results}
              searching={menu.searching}
              query={menu.query}
              countFor={menu.countFor}
              recentShown={menu.recentShown}
              onToggleRecent={menu.toggleRecent}
              // A result from another Host, Venue or Club Admin studio switches into
              // it, so it passes the same verified-email gate a role switch does.
              onOpen={(found) =>
                found.mode && found.mode !== mode
                  ? emailGate.guard(found.mode, () => menu.open(found))
                  : menu.open(found)
              }
            />
          )}
          <StudioAppCard target={{ mode }} />
        </YStack>
      </RefreshScrollView>
      {emailGate.dialog}
    </StackScreen>
  );
}

/** /venues/options */
export function VenueOptionsScreen() {
  return <StudioOptionsScreen mode="VENUE" testID="venue-options-screen" />;
}

/** /host/options */
export function HostOptionsScreen() {
  return <StudioOptionsScreen mode="HOST" testID="host-options-screen" />;
}

/** /clubs/options */
export function ClubOptionsScreen() {
  return <StudioOptionsScreen mode="CLUB" testID="club-options-screen" />;
}

/** /products/options — behind the product flag, like the brand dashboard. */
export function BrandOptionsScreen() {
  return <StudioOptionsScreen mode="ECOMM" testID="brand-options-screen" />;
}
