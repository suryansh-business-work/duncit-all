import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';
import { crmApp, memberApp, mobilePlatform, storeChecklist } from '../mocks/mobile-apps.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));

import CustomAppGuide, { needsCustomAppConfirmation } from '../../src/pages/mobile-apps/release/CustomAppGuide';
import PlatformReleases from '../../src/pages/mobile-apps/platform/PlatformReleases';

/** Tech › Mobile Applications › Releases: the Custom App checklist, shown only while it is still to confirm. */

const waiting = () => crmApp({ ios: mobilePlatform({ platform: 'IOS', identifier: 'test.example.crm', distribution: 'APPLE_CUSTOM_APP', distribution_state: 'NEEDS_CONFIRMATION' }) });
const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const show = (app: ReturnType<typeof crmApp>) =>
  renderWithProviders(<></>, {
    routes: <Route path="*" element={<><CustomAppGuide app={app} /><Where /></>} />,
  });

beforeEach(() => resetOps());

describe('needsCustomAppConfirmation', () => {
  it('is true only for a Custom App on iOS that still waits to be confirmed', () => {
    expect(needsCustomAppConfirmation(waiting())).toBe(true);
    expect(needsCustomAppConfirmation(crmApp())).toBe(false);
    expect(needsCustomAppConfirmation(memberApp())).toBe(false);
    expect(needsCustomAppConfirmation(crmApp({ ios: mobilePlatform({ platform: 'IOS', distribution: 'APPLE_CUSTOM_APP', distribution_state: 'NOT_CONFIGURED' }) }))).toBe(false);
    expect(needsCustomAppConfirmation(crmApp({ ios: mobilePlatform({ platform: 'IOS', distribution: 'PUBLIC', distribution_state: 'NEEDS_CONFIRMATION' }) }))).toBe(false);
  });
});

describe('the Custom App guide', () => {
  it('lists what to confirm in Apple Business Manager and App Store Connect, with the link to Apple Business Manager', () => {
    show(waiting());
    const guide = screen.getByTestId('custom-app-guide');
    expect(within(guide).getByText('Duncit CRM is a Custom App. Confirm these before it is sent to Apple.')).toBeInTheDocument();
    expect(within(guide).getAllByRole('listitem')).toHaveLength(4);
    expect(guide).toHaveTextContent('Organization ID');
    expect(guide).toHaveTextContent('Pricing and Availability');
    expect(guide).toHaveTextContent('Apps and Books');
    expect(within(guide).getByRole('link', { name: 'Apple Business Manager' })).toHaveAttribute('href', 'https://business.apple.com');
  });

  it('takes the person to Settings, Distribution of that application', () => {
    show(waiting());
    fireEvent.click(screen.getByRole('button', { name: 'Open Distribution' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/mobile-apps/duncit-crm/settings/distribution');
  });

  it('shows nothing once it is confirmed, and nothing for a public application', () => {
    show(crmApp());
    expect(screen.queryByTestId('custom-app-guide')).not.toBeInTheDocument();
    show(memberApp());
    expect(screen.queryByTestId('custom-app-guide')).not.toBeInTheDocument();
  });
});

describe('where the guide appears', () => {
  const seed = () => {
    ops.q.StoreChecklist = { data: { storeChecklist: storeChecklist({ platform: 'IOS', items: [], can_submit: true, declarations: null }) } };
  };

  it('sits at the top of the iOS releases section', () => {
    seed();
    renderWithProviders(<PlatformReleases app={waiting()} platform="IOS" />);
    expect(screen.getByTestId('custom-app-guide')).toBeInTheDocument();
  });

  it('is not part of the Android releases section', () => {
    seed();
    renderWithProviders(<PlatformReleases app={waiting()} platform="ANDROID" />);
    expect(screen.queryByTestId('custom-app-guide')).not.toBeInTheDocument();
  });
});
