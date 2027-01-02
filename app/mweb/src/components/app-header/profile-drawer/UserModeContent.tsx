import { Box } from '@mui/material';
import {
  studioSwitcherRows,
  type AutoPodActionCounts,
  type ProfileMenuFlags,
  type ProfileMenuKey,
} from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';
import ProfileIdentity from './ProfileIdentity';
import ProfileCompletion from './ProfileCompletion';
import QuickAccess from './QuickAccess';
import DuncitCoinCard from './DuncitCoinCard';
import StudioList from './StudioList';
import AdSlot from '../../ads/AdSlot';
import type { StudioMode } from '../../../studio-mode';
import { useStudioEmailGate } from '../../../hooks/useStudioEmailGate';
import { profileCompletion } from '../../../pages/account-page/account-edit/completion';

interface UserModeContentProps {
  me: any;
  roles: string[];
  /** Studio mode in effect: it carries the tick. */
  mode: StudioMode;
  /** Auto Pods waiting per role: the red counts. */
  autoPodCounts?: AutoPodActionCounts | null;
  /** The server flags the menu is gated on (`useMenuFlags`). */
  flags: ProfileMenuFlags;
  /** Per-tile counts for Quick Access (the Chats unread count). */
  badgeCounts?: Readonly<Partial<Record<ProfileMenuKey, number>>>;
  onNavigate: (to: string) => void;
  /** Jumps into a studio, or back to User mode. */
  onSwitch: (mode: StudioMode) => void;
}

/** The top of the account menu: the profile card (with the completion nudge
 * inside it while the profile is incomplete, and a partner's studios under it),
 * Quick Access, the Duncit Coin card in User mode and the sponsored slot. The section cards follow, from <MenuSections/>. Native twin:
 * Sidebar/SidebarUserContent. */
export default function UserModeContent({
  me,
  roles,
  mode,
  autoPodCounts,
  flags,
  badgeCounts,
  onNavigate,
  onSwitch,
}: Readonly<UserModeContentProps>) {
  const percent = profileCompletion(me ?? {});
  const studios = studioSwitcherRows(roles, { products: flags.products === true });
  const inUserMode = mode === 'USER';
  // Host, Venue and Club Admin wait for a verified email: the row says so
  // instead of opening them.
  const emailGate = useStudioEmailGate();
  return (
    <>
      <Box data-tour="profile-details">
        <ProfileIdentity
          me={me}
          onClick={() => onNavigate('/profile')}
          studios={
            studios.length > 0 && (
              <StudioList studios={studios} mode={mode} counts={autoPodCounts} onOpen={(studio) => emailGate.guard(studio, () => onSwitch(studio))} />
            )
          }
        >
          {percent < 100 && <ProfileCompletion percent={percent} onComplete={() => onNavigate('/account')} />}
        </ProfileIdentity>
      </Box>
      <QuickAccess flags={flags} badgeCounts={badgeCounts} onNavigate={onNavigate} />
      {inUserMode && <DuncitCoinCard onNavigate={onNavigate} />}
      <AdSlot position="SIDEBAR" variant="card" sx={{ width: 'auto', mx: `${spacing.screen}px`, mb: 1.5 }} />
    </>
  );
}
