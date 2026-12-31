import { YStack } from 'tamagui';
import {
  studioSwitchOrder,
  type AutoPodActionCounts,
  type PartnerStudioMode,
  type ProfileMenuFlags,
  type ProfileMenuKey,
} from '@duncit/utils';

import { profileCompletion, type ProfileForCompletion } from '@/utils/profile-completion';
import type { MenuRoute } from '@/navigation/types';
import type { StudioMode } from '@/utils/studio-mode';
import { AdSlot } from '@/components/ads/AdSlot';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { TourAnchor } from '@/tours/TourAnchor';
import { SidebarProfileIdentity, type SidebarIdentityUser } from './SidebarProfileIdentity';
import { SidebarProfileCompletion } from './SidebarProfileCompletion';
import { SidebarQuickAccess } from './SidebarQuickAccess';
import { SidebarDuncitCoinCard } from './SidebarDuncitCoinCard';
import { SidebarStudioList } from './SidebarStudioList';

/** The top of the account menu — RN twin of mWeb's <UserModeContent/>: the
 * profile card (with the completion nudge inside it while the profile is
 * incomplete, and a partner's studios under it), Quick Access, the Duncit Coin
 * card in User mode and the sponsored slot. The section cards
 * follow, from <SidebarSections/>. Identity and completion both come from the
 * user info record (useMe). */
export function SidebarUserContent({
  me,
  account,
  accountLoading = false,
  roles,
  mode,
  lastStudio = null,
  autoPodCounts,
  flags,
  badgeCounts,
  onNavigate,
  onSwitch,
}: Readonly<{
  me?: SidebarIdentityUser | null;
  account?: ProfileForCompletion | null;
  /**
   * The completion record is still in flight. An unanswered account completes
   * to a low percentage, which would flash the nudge at a profile that is
   * actually finished.
   */
  accountLoading?: boolean;
  roles: readonly string[];
  /** Studio mode in effect: it carries the tick. */
  mode: StudioMode;
  /** The studio opened last, listed first in User mode. */
  lastStudio?: PartnerStudioMode | null;
  /** Auto Pods waiting per role: the red counts. */
  autoPodCounts?: AutoPodActionCounts;
  /** The server flags the menu is gated on (`useMenuFlags`). */
  flags: ProfileMenuFlags;
  /** Per-tile counts for Quick Access (the Chats unread count). */
  badgeCounts?: Readonly<Partial<Record<ProfileMenuKey, number>>>;
  onNavigate: (route: MenuRoute) => void;
  /** Jumps into a studio, or back to User mode. */
  onSwitch: (mode: StudioMode) => void;
}>) {
  const percent = profileCompletion(account ?? {});
  const showIncomplete = !accountLoading && percent < 100;
  const studios = studioSwitchOrder(mode, lastStudio, roles, { products: flags.products === true });
  const inUserMode = mode === 'USER';
  // Host, Venue and Club Admin wait for a verified email: the row says so
  // instead of opening them.
  const emailGate = useStudioEmailGate();
  return (
    <YStack testID="sidebar-user-content">
      <TourAnchor tour="profile" anchor="profile-details">
        <SidebarProfileIdentity
          me={me}
          inUserMode={inUserMode}
          onPress={() => (inUserMode ? onNavigate('Profile') : onSwitch('USER'))}
          studios={
            studios.length > 0 ? (
              <SidebarStudioList
                studios={studios}
                mode={mode}
                counts={autoPodCounts}
                onOpen={(studio) => emailGate.guard(studio, () => onSwitch(studio))}
              />
            ) : null
          }
        >
          {showIncomplete ? (
            <SidebarProfileCompletion percent={percent} onComplete={() => onNavigate('Account')} />
          ) : null}
        </SidebarProfileIdentity>
      </TourAnchor>
      <SidebarQuickAccess flags={flags} badgeCounts={badgeCounts} onNavigate={onNavigate} />
      {emailGate.dialog}
      {inUserMode ? <SidebarDuncitCoinCard onNavigate={onNavigate} /> : null}
      <AdSlot position="SIDEBAR" variant="card" />
    </YStack>
  );
}
