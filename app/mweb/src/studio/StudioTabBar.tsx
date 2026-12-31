import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BottomNavigationAction } from '@mui/material';
import AppsIcon from '@mui/icons-material/Apps';
import HomeIcon from '@mui/icons-material/Home';
import MenuIcon from '@mui/icons-material/Menu';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import {
  STUDIO_HOMES,
  resolveMode,
  studioHomeTabs,
  venueSmartFlagReader,
  type PartnerStudioMode,
  type StudioHomeTab,
} from '@duncit/utils';
import { PRODUCT_VISIBILITY_FLAG } from '@duncit/app-settings';
import BottomBar from '../components/BottomBar';
import BottomNav from '../components/BottomNav';
import { useFeatureFlag, usePublicFeatureFlags } from '../hooks/useFeatureFlag';
import { useUserInfo } from '../user-info/useUserInfo';
import { studioTabPath } from './studioPaths';
import { useStudioCopy } from './useStudioCopy';

const ICONS: Readonly<Record<StudioHomeTab['icon'], ReactNode>> = {
  'space-dashboard': <SpaceDashboardIcon />,
  apps: <AppsIcon />,
  'person-outline': <PersonOutlineIcon />,
  home: <HomeIcon />,
  'receipt-long': <ReceiptLongIcon />,
  'point-of-sale': <PointOfSaleIcon />,
  'table-restaurant': <TableRestaurantIcon />,
  menu: <MenuIcon />,
};

/**
 * A studio's own tabs in the app's bottom bar, on its home and on the Venue
 * Smart pages its tabs open: the tabs its own app has. An account that does
 * not hold the studio keeps the member's bar. Native twin: StudioTabBar.
 */
export default function StudioTabBar({ mode }: Readonly<{ mode: PartnerStudioMode }>) {
  const { t } = useStudioCopy();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { me } = useUserInfo();
  const products = useFeatureFlag(PRODUCT_VISIBILITY_FLAG);
  const isOn = venueSmartFlagReader(usePublicFeatureFlags());
  const home = STUDIO_HOMES[mode];
  if (resolveMode(mode, me?.roles ?? [], { products }) !== mode) return <BottomNav />;

  const tabs = studioHomeTabs(home.id, isOn).map((tab) => ({ ...tab, path: studioTabPath(mode, tab.name) }));
  const here = new URLSearchParams(search).get('search') === '1' ? studioTabPath(mode, 'StudioTab') : `${pathname.replace(/\/$/, '')}${search}`;
  const active = tabs.find((tab) => tab.path === here)?.path ?? false;
  return (
    <BottomBar label={t(home.nameKey)} testId="studio-tab-bar" value={active} onChange={(path) => navigate(path)}>
      {tabs.map((tab) => (
        <BottomNavigationAction
          key={tab.name}
          data-testid={`studio-tab-${tab.name}`}
          value={tab.path}
          aria-current={tab.path === active ? 'page' : undefined}
          label={t(tab.labelKey)}
          icon={<span className="nav-icon-wrap">{ICONS[tab.icon]}</span>}
        />
      ))}
    </BottomBar>
  );
}
