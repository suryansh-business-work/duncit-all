import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProductDomains } from '@duncit/utils';

import { SignInDialog } from '../components/auth/SignInDialog';
import { FooterMore } from '../components/footer/FooterMore';
import { ExtrasSection } from '../components/header/mobile-menu/ExtrasSection';
import type { StoreHomeSection, StoreSectionItem } from '../graphql/catalog';
import { ProfilePage } from '../pages/account/ProfilePage';
import { EarnPromoSection } from '../pages/home/sections/EarnPromoSection';
import { OnboardingMeetingSection } from '../pages/home/sections/OnboardingMeetingSection';

vi.mock('../i18n', () => ({ useStoreT: () => ({ t: (key: string) => key }) }));
vi.mock('../app/providers/StoreSettingsProvider', () => ({
  useStoreSettings: () => ({ support_email: '', support_phone: '', social_links: [], footer_links: [] }),
}));
vi.mock('../components/header/navigation', () => ({ useNavigationData: () => ({ categories: [], pet_types: [], pages: [] }) }));
vi.mock('../components/preferences', () => ({ usePreferencesDrawer: () => ({ openPreferences: () => undefined }) }));
vi.mock('../app/providers/SessionProvider', () => ({
  useStoreSession: () => ({ me: null, dialogOpen: true, closeSignIn: () => undefined, completeSignIn: () => undefined }),
}));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  useQuery: () => ({ data: undefined }),
}));
vi.mock('../components/auth/password-sign-in', () => ({ PasswordSignInForm: () => null }));
vi.mock('../components/auth/otp-sign-in', () => ({ OtpSignInForm: () => null }));
vi.mock('../components/auth/GoogleSignInButton', () => ({ GoogleSignInButton: () => null }));
vi.mock('../pages/account/AccountLayout', () => ({ AccountLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('../pages/account/AccountMenuList', () => ({ AccountMenuList: () => null }));
// A dialog renders through a portal, which a server render leaves empty: draw its content in place.
vi.mock('@mui/material', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mui/material')>()),
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? <div role="dialog">{children}</div> : null),
}));

const draw = (node: ReactNode) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

const earnSection: StoreHomeSection = {
  id: 'earn',
  kind: 'EARN_PROMO',
  title: '',
  subtitle: '',
  items: [],
  collection: null,
  products: [],
  categories: [],
  pet_types: [],
  brands: [],
  discount_tiers: [],
  ends_at: null,
  tabs: [],
  posts: [],
  reviews: [],
  combos: [],
  breeds: [],
};

describe('links to other Duncit sites follow the Tech-portal product domains', () => {
  beforeEach(() => {
    setProductDomains({ mweb_url: 'https://m.example.com', earnwith_url: 'https://earn.example.com' });
  });

  afterEach(() => {
    setProductDomains(null);
  });

  it('sends Earn with Duncit from the footer, the mobile menu and the home promo to the loaded address', () => {
    expect(draw(<FooterMore />)).toContain('href="https://earn.example.com"');
    expect(draw(<ExtrasSection onNavigate={() => undefined} />)).toContain('href="https://earn.example.com"');
    expect(draw(<EarnPromoSection section={earnSection} />)).toContain('href="https://earn.example.com"');
  });

  it("keeps the operator's own promo link over the loaded address", () => {
    const item: StoreSectionItem = {
      id: 'promo',
      eyebrow: '',
      title: '',
      subtitle: '',
      image_url: '',
      mobile_image_url: '',
      dark_image_url: '',
      dark_mobile_image_url: '',
      video_url: '',
      cta_label: '',
      link: 'https://promo.example.com/earn',
    };
    expect(draw(<EarnPromoSection section={{ ...earnSection, items: [item] }} />)).toContain('href="https://promo.example.com/earn"');
  });

  it('opens each onboarding-meeting role page on the loaded Earn with Duncit', () => {
    const html = draw(<OnboardingMeetingSection />);
    expect(html).toMatch(/href="https:\/\/earn\.example\.com\/[^"]+"/);
    expect(html).not.toContain('earnwith.duncit.com');
  });

  it('sends a new shopper to the loaded mWeb signup and the profile edit to the loaded mWeb profile', () => {
    expect(draw(<SignInDialog />)).toContain('href="https://m.example.com/signup"');
    expect(draw(<ProfilePage />)).toContain('href="https://m.example.com/profile"');
  });

  it('reads the address at render time, so a later answer changes the next render', () => {
    expect(draw(<FooterMore />)).toContain('href="https://earn.example.com"');
    setProductDomains({ earnwith_url: 'https://earn2.example.com' });
    expect(draw(<FooterMore />)).toContain('href="https://earn2.example.com"');
  });
});
