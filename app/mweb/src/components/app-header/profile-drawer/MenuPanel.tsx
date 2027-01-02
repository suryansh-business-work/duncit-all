import { Box } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitRoundButton } from '@duncit/buttons';
import { dock, spacing } from '@duncit/auth-tokens';
import { useNavigate } from 'react-router';
import { useStudioMode } from '../../../StudioModeContext';
import { useAutoPodCounts } from '../../../hooks/useAutoPodCounts';
import { useTranslation } from '../../../i18n/useTranslation';
import { resolveMode, studioSwitchPath, type StudioMode } from '../../../studio-mode';
import AppearanceCard from './AppearanceCard';
import DrawerFooter from './DrawerFooter';
import MenuRefreshBar from './MenuRefreshBar';
import MenuSections from './MenuSections';
import MenuSkeleton from './MenuSkeleton';
import UserModeContent from './UserModeContent';
import { useMenuFlags } from './useMenuFlags';
import { useChatUnreadTotal } from '../../chat-state/useChatUnreadTotal';

/** The pinned logout block's height: a focused row scrolls clear of it. */
const FOOTER_CLEARANCE = `${dock.height + spacing.xxl + spacing.sm}px`;

interface Props {
  /** Closes the menu — the page hands back to the previous route. */
  onClose: () => void;
  /** The account query is still in flight with nothing cached — body skeletons. */
  loading?: boolean;
  /** A read is in flight over content already on screen — the top bar runs. */
  refreshing?: boolean;
  /** The policy links are still in flight — that group skeletons its own row. */
  policiesLoading?: boolean;
  me: any;
  publicPolicies: { id: string; slug: string; title: string }[];
  policiesOpen: boolean;
  setPoliciesOpen: (fn: (v: boolean) => boolean) => void;
  onLogout: () => void;
}

/** Body of the account menu page (/menu): the profile card with the studios the
 * account can jump into, Quick Access, the Duncit Coin card, the five collapsible
 * section cards (policies in Support) and Appearance, with logout pinned under
 * them as on native. It is a full page rather than a drawer so the
 * browser Back button and a refresh behave like any other route — the ✕ in the
 * header is what returns to where the user came from. */
export default function MenuPanel({
  onClose,
  loading = false,
  refreshing = false,
  policiesLoading = false,
  me,
  publicPolicies,
  policiesOpen,
  setPoliciesOpen,
  onLogout,
}: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { mode, setMode } = useStudioMode();
  const flags = useMenuFlags();
  // Unread lines across the member's pod and club rooms: the Chats tile's badge.
  const unreadChats = useChatUnreadTotal(Boolean(me));
  const showProducts = flags.products === true;
  const roles: string[] = me?.roles ?? [];
  // Fetched with the menu, so a jump already knows whether an Auto Pod is waiting on the role being switched into.
  const autoPods = useAutoPodCounts(roles);
  // Products off drops the E-commerce studio from the switcher AND from a
  // persisted mode, so nobody is left sitting in a studio whose pages are gated.
  const studioAccess = { products: showProducts };
  const effectiveMode = resolveMode(mode, roles, studioAccess);
  // Leaving the menu PUSHES the destination over it, so Back from that page
  // returns to /menu, as on native; the ✕ is the way out of the menu itself.
  const go = (to: string) => navigate(to);
  // Lands on the role's Studio page; an Auto Pod waiting on the role wins over
  // it. User mode goes Home.
  const switchTo = (next: StudioMode) => {
    setMode(next);
    go(studioSwitchPath(next, autoPods.counts));
  };

  return (
    <Box
      data-testid="menu-panel"
      sx={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}
    >
      <Box sx={{ px: `${spacing.screen}px`, py: 1, display: 'flex', justifyContent: 'flex-end' }}>
        <DuncitRoundButton
          data-testid="menu-close"
          tone="paper"
          onClick={onClose}
          aria-label={t('mweb.home.closeMenu')}
          sx={{ width: 40, height: 40, minWidth: 40, minHeight: 40, borderColor: 'var(--duncit-card-border)' }}
        >
          <CloseIcon />
        </DuncitRoundButton>
      </Box>

      <MenuRefreshBar active={refreshing} />

      <Box sx={{ flex: 1, pt: 0.5, '& :focus-visible': { scrollMarginBottom: FOOTER_CLEARANCE } }}>
        {loading ? (
          <MenuSkeleton />
        ) : (
          <UserModeContent
            me={me}
            roles={roles}
            mode={effectiveMode}
            autoPodCounts={autoPods.counts}
            flags={flags}
            badgeCounts={{ chats: unreadChats }}
            onNavigate={go}
            onSwitch={switchTo}
          />
        )}

        <MenuSections
          flags={flags}
          onNavigate={go}
          publicPolicies={publicPolicies}
          policiesLoading={policiesLoading}
          policiesOpen={policiesOpen}
          setPoliciesOpen={setPoliciesOpen}
        />
        <AppearanceCard />
      </Box>

      <Box
        data-testid="menu-footer"
        sx={{ position: 'sticky', bottom: 0, zIndex: 1, bgcolor: 'background.default', pb: 'env(safe-area-inset-bottom)' }}
      >
        <DrawerFooter onLogout={onLogout} />
      </Box>
    </Box>
  );
}
