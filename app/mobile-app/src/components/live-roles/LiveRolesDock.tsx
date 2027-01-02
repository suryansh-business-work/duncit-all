import { useEffect, useState } from 'react';
import { Animated, type LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dock, spacing } from '@duncit/auth-tokens';

import { useBarSlide } from '@/components/BottomNav';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { BOTTOM_NAV_BASE_HEIGHT } from '@/hooks/useBottomNavSpace';
import { useMyLiveRoles } from '@/hooks/useMyLiveRoles';
import { useTranslation } from '@/hooks/useTranslation';
import { useLiveBarStore } from '@/stores/live-bar.store';
import { liveRoleGroups, type LiveRole } from '@/utils/live-roles';

import { LiveRoleCarousel } from './LiveRoleCarousel';
import { LiveRoleSheets } from './LiveRoleSheets';

interface Props {
  /** False on a page with no bottom menu: the bar then sits on the screen's edge. */
  navShown: boolean;
}

function LiveRolesBar({ navShown }: Readonly<Props>) {
  const { t } = useTranslation();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { roles, refetch } = useMyLiveRoles(focused);
  const groups = liveRoleGroups(roles);
  const [openRole, setOpenRole] = useState<LiveRole | null>(null);
  const open = groups.find((group) => group.role === openRole);
  // It follows the menu: down into its place, and smaller, while the page is read.
  const slide = useBarSlide(BOTTOM_NAV_BASE_HEIGHT);
  const compact = navShown && slide.hidden;

  // Everything else at the foot of the app stands above the full-size bar.
  const [barHeight, setBarHeight] = useState(0);
  const setHeight = useLiveBarStore((s) => s.setHeight);
  const taken = focused && groups.length > 0 ? barHeight + spacing.sm : 0;
  useEffect(() => {
    setHeight(taken);
    return () => setHeight(0);
  }, [taken, setHeight]);

  if (groups.length === 0) return null;

  const measure = (event: LayoutChangeEvent) => setBarHeight(event.nativeEvent.layout.height);

  return (
    <>
      <Animated.View
        testID="live-bar"
        role="region"
        aria-label={t('mweb.liveRoles.barLabel')}
        pointerEvents="box-none"
        onLayout={compact ? undefined : measure}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: insets.bottom + (navShown ? BOTTOM_NAV_BASE_HEIGHT : dock.gap) + spacing.sm,
          },
          navShown ? slide.style : undefined,
        ]}
      >
        <LiveRoleCarousel groups={groups} compact={compact} onOpen={setOpenRole} />
      </Animated.View>
      {open ? (
        <LiveRoleSheets
          key={open.role}
          group={open}
          onClose={() => setOpenRole(null)}
          refetch={refetch}
        />
      ) : null}
    </>
  );
}

/**
 * Home's live strip: what is on right now for this member, by role, above the
 * bottom menu. Nothing live, nothing drawn. Its own boundary, so a fault here
 * never takes Home down. mWeb twin: the live bar on HomePage.
 */
export function LiveRolesDock({ navShown }: Readonly<Props>) {
  return (
    <ErrorBoundary route="HomeTab">
      <LiveRolesBar navShown={navShown} />
    </ErrorBoundary>
  );
}
