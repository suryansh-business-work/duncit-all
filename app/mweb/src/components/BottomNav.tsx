import { BottomNavigationAction } from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import ExploreIcon from '@mui/icons-material/Explore';
import GroupsIcon from '@mui/icons-material/Groups';
import StoreIcon from '@mui/icons-material/Store';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import { useLocation, useNavigate } from 'react-router';
import { useProductVisibility } from '@duncit/app-settings';
import { SWIPE_MENU, swipeDestination } from '@duncit/utils';
import BottomBar from './BottomBar';
import BottomNavIcon from './BottomNavIcon';
import { useBarOnScroll } from '../hooks/useBarOnScroll';
import { usePageSwipe } from '../hooks/usePageSwipe';
import { useCart } from './cart/CartContext';
import { useTranslation } from '../i18n/useTranslation';

const CART_PATH = '/cart';
/** The lists that are read top to bottom: the bar steps aside while they move. */
const READING_PAGES = new Set(['/', '/clubs', '/venues']);

/** The four destinations that are always in the bar. Chats and Following moved
 * into the account menu; a visitor reaches a space to meet and their basket
 * from here instead. */
const TABS = [
  { value: '/', labelKey: 'mweb.nav.home', icon: <HomeIcon />, testId: 'HomeTab' },
  { value: '/explore', labelKey: 'mweb.nav.explore', icon: <ExploreIcon />, testId: 'Explore' },
  { value: '/clubs', labelKey: 'mweb.nav.clubs', icon: <GroupsIcon />, testId: 'Clubs' },
  { value: '/venues', labelKey: 'mweb.nav.venues', icon: <StoreIcon />, testId: 'Venues' },
];

/** The fifth, and only while there is something to buy. With products off the
 * remaining four keep the whole bar — MUI gives every action `flex: 1`, so they
 * redistribute on their own rather than leaving a gap where the cart was. */
const CART_TAB = { value: CART_PATH, labelKey: 'mweb.nav.cart', icon: <ShoppingCartIcon />, testId: 'Cart' };

export default function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { totalCount } = useCart();
  const { visible: productsVisible } = useProductVisibility();
  const tabs = productsVisible ? [...TABS, CART_TAB] : TABS;

  // Match the active tab from the path. Club/pod detail (/club/:slug…) maps to
  // Clubs; pages that don't belong to a tab highlight none (not Home). The
  // Studio's pages live UNDER /clubs/… and /venues/… (Your Clubs, Fees, Food
  // Menu…): they are not the member's Clubs or Venues tab, so none lights up.
  const matchActive = (): string | false => {
    if (pathname === '/') return '/';
    if (pathname.startsWith('/explore')) return '/explore';
    if (pathname === '/clubs' || pathname.startsWith('/club/')) return '/clubs';
    // `/venue/:id` too — a venue's own page belongs to the tab that lists them.
    if (pathname === '/venues' || pathname.startsWith('/venue/')) return '/venues';
    if (pathname.startsWith(CART_PATH)) return CART_PATH;
    return false;
  };
  const active = matchActive();
  // A swipe steps along the bar, and past either end it opens the account menu.
  usePageSwipe((way) => {
    const to = swipeDestination(tabs.map((tab) => tab.value), pathname, way);
    if (to) navigate(to === SWIPE_MENU ? '/menu' : to);
  });
  const hidden = useBarOnScroll(READING_PAGES.has(pathname), pathname);
  // The badge is a bare number; the tab's name says what it counts. It starts
  // with the visible label (WCAG 2.5.3), and an empty cart keeps the plain name.
  const cartCountLabel =
    totalCount === 1
      ? t('mweb.cart.navCountOne')
      : t('mweb.cart.navCountMany', { vars: { count: totalCount } });
  const cartLabel = totalCount > 0 ? cartCountLabel : undefined;

  return (
    <BottomBar label={t('mweb.a11y.mainNavigation')} testId="bottom-nav" hidden={hidden} value={active} onChange={(value) => navigate(value)}>
      {tabs.map((tab) => (
        <BottomNavigationAction
          key={tab.value}
          data-testid={`tab-bar-${tab.testId}`}
          value={tab.value}
          aria-current={tab.value === active ? 'page' : undefined}
          aria-label={tab.value === CART_PATH ? cartLabel : undefined}
          label={t(tab.labelKey)}
          icon={
            <BottomNavIcon
              icon={tab.icon}
              count={tab.value === CART_PATH ? totalCount : 0}
              badgeTestId={tab.value === CART_PATH ? 'tab-bar-cart-count' : undefined}
            />
          }
        />
      ))}
    </BottomBar>
  );
}
