import { useMemo } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Skeleton, Stack, Typography } from '@mui/material';
import AppsIcon from '@mui/icons-material/Apps';
import { PRODUCT_VISIBILITY_FLAG } from '@duncit/app-settings';
import {
  STUDIO_HOMES,
  STUDIO_OPTIONS_ENTRY,
  canSwitchVenues,
  heldStudioModes,
  studioOptionsFor,
  type PartnerStudioMode,
  type SwitchableVenue,
} from '@duncit/utils';
import { useStudioMode } from '../../StudioModeContext';
import StudioAppCard from '../../components/StudioAppCard';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useFeatureFlag, usePublicFeatureFlags } from '../../hooks/useFeatureFlag';
import { useStudioEmailGate } from '../../hooks/useStudioEmailGate';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import StudioDashboard from '../../studio/dashboard/StudioDashboard';
import { StudioAccount, StudioMore } from '../../studio/StudioRows';
import { studioTabPath, studioView, type StudioView } from '../../studio/studioPaths';
import { useStudioCopy } from '../../studio/useStudioCopy';
import { useUserInfo } from '../../user-info/useUserInfo';
import VenueSwitcher from '../venue-manage-page/VenueSwitcher';
import { MY_VENUES_SWITCHER } from '../venue-manage-page/queries';
import StudioEmailGateNotice from './StudioEmailGateNotice';
import StudioOptionsList from './StudioOptionsList';
import StudioRoleSwitcher from './StudioRoleSwitcher';
import StudioSearchField from './StudioSearchField';
import { useStudioMenu } from './useStudioMenu';

/**
 * Venue Options: the venue every venue option opens for. The pick is
 * remembered, so the dashboard, availability, settings, requests and pods
 * pages all open on it.
 */
function VenueOptionsPicker({ venues, venueId, selectVenue }: Readonly<{ venues: SwitchableVenue[]; venueId: string | null; selectVenue: (id: string) => void }>) {
  const { t } = useTranslation();
  if (!canSwitchVenues(venues)) return null;
  return (
    <Stack spacing={0.75} sx={{ px: 2 }} data-testid="studio-options-venue">
      <VenueSwitcher venues={venues} venueId={venueId} onChange={selectVenue} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('mweb.studioOptions.selectVenueHint')}
      </Typography>
    </Stack>
  );
}

interface TabProps {
  view: Exclude<StudioView, 'studio'>;
  mode: PartnerStudioMode;
  menu: ReturnType<typeof useStudioMenu>;
  venue: SwitchableVenue | null;
}

/** The studio home's tab the address names, beside the options. */
function StudioTab({ view, mode, menu, venue }: Readonly<TabProps>) {
  if (view === 'account') return <StudioAccount />;
  if (view === 'more') return <StudioMore />;
  return <StudioDashboard mode={mode} menu={menu} venue={venue} />;
}

/**
 * The Studio's home (@duncit/utils STUDIO_HOMES): the studio app's own tabs,
 * by the address — its dashboard first, then every option, the account and,
 * with Venue Smart, More. The tab bar is the app shell's (StudioTabBar).
 *
 * The options: the page the drawer's one "Studio" entry, the header role chip
 * and a role switch all open: the role's options under the same groups, in the
 * same order, as the Partner app's sidebar (@duncit/utils studio-options), with
 * one search over every studio held. A partner with more than one role switches
 * between them at the top; the path (`/host/options`, `/venues/options`, …) is
 * the role, so a refresh, Back and a shared link all keep it.
 */
export default function StudioOptionsPage({ mode }: Readonly<{ mode: PartnerStudioMode }>) {
  const { t } = useStudioCopy();
  const navigate = useNavigate();
  // `?search=1`: opened from the header's search icon, so the search box takes the focus.
  const [params] = useSearchParams();
  const { me, loading } = useUserInfo();
  const autoPods = useFeatureFlag('auto_pods');
  const products = useFeatureFlag(PRODUCT_VISIBILITY_FLAG);
  const { setMode } = useStudioMode();
  const emailGate = useStudioEmailGate();
  const entry = STUDIO_OPTIONS_ENTRY[mode];
  const userRoles = me?.roles;
  const roles = useMemo<string[]>(() => userRoles ?? [], [userRoles]);
  const appFlags = usePublicFeatureFlags();
  const items = studioOptionsFor(mode, roles, { autoPods, appFlags });
  // The roles the switcher offers — the same list the role switch offers.
  const held = useMemo(() => heldStudioModes(roles, { products }), [roles, products]);
  const menu = useStudioMenu(mode, roles, held, autoPods);
  // Reached by a link or a remembered role: the studio stays hidden behind
  // the same "verify your email first" message the entries show.
  const locked = !loading && emailGate.blocks(mode);
  const view = studioView(params);
  const { data: venueData } = useQuery(MY_VENUES_SWITCHER, { fetchPolicy: 'cache-and-network', skip: mode !== 'VENUE' || locked });
  const venues = venueData?.myVenues ?? [];
  const { venue, venueId, selectVenue } = useSelectedVenue(venues);
  // Switching here is a role switch like any other: the role is remembered,
  // and the path changes with it so a refresh, Back and a shared link keep it.
  // It REPLACES the entry — Back leaves the Studio instead of stepping back
  // through every role that was looked at.
  // A Host, Venue or Club Admin tab on an unverified email explains the gate
  // instead, so a role that cannot be opened is never remembered.
  const switchRole = (next: PartnerStudioMode) =>
    emailGate.guard(next, () => {
      setMode(next);
      navigate(studioTabPath(next, 'StudioTab'), { replace: true });
    });

  // A studio the account does not hold has no options to list.
  if (!loading && items.length === 0) return <Navigate to="/" replace />;

  let body = (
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
      onOpen={(found) => (found.mode && found.mode !== mode ? emailGate.guard(found.mode, () => menu.open(found)) : menu.open(found))}
    />
  );
  if (loading) {
    body = (
      <Box sx={{ px: 2 }} data-testid="studio-options-loading">
        <Skeleton variant="rounded" height={240} />
      </Box>
    );
  } else if (locked) {
    body = <StudioEmailGateNotice />;
  }

  const showPicker = mode === 'VENUE' && !locked && !loading && view !== 'account' && view !== 'more' && !menu.searching;
  const title = t(entry.labelKey);

  return (
    <Stack spacing={2} sx={{ py: 2, maxWidth: 760, mx: 'auto', width: '100%' }} data-testid={`studio-options-${mode.toLowerCase()}`}>
      <Box sx={{ px: 2 }}>
        <StudioPageHeader icon={<AppsIcon fontSize="small" />} title={view === 'studio' ? title : t(STUDIO_HOMES[mode].nameKey)} />
      </Box>
      {view === 'studio' && <StudioRoleSwitcher modes={held} value={mode} onChange={switchRole} />}
      {view === 'studio' && !locked && !loading && (
        <Box sx={{ px: 2 }}>
          <StudioSearchField value={menu.query} onChange={menu.setQuery} focusOnOpen={params.get('search') === '1'} />
        </Box>
      )}
      {showPicker && <VenueOptionsPicker venues={venues} venueId={venueId} selectVenue={selectVenue} />}
      {view === 'studio' || loading || locked ? body : <Box sx={{ px: 2 }}><StudioTab view={view} mode={mode} menu={menu} venue={venue} /></Box>}
      {view === 'studio' && <StudioAppCard target={{ mode }} sx={{ mx: 2 }} />}
    </Stack>
  );
}
