import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { PUBLIC_FEATURE_FLAGS } from '@duncit/app-settings';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { partnerUser, renderWithProviders } from '../../__tests__/render';
import { myVenue as venue, myVenuesMock as venuesMock } from '../../__tests__/venue-fixtures';
import { SELECTED_VENUE_KEY } from '../../components/venue/useSelectedVenue';
import { MY_VENUES } from '../register-venue-page/queries';
import StudioOptionsPage from './StudioOptionsPage';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const flagsMock = (autoPods: boolean, off: string[] = []): MockedResponse => ({
  request: { query: PUBLIC_FEATURE_FLAGS, variables: {} },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      publicFeatureFlags: [
        { __typename: 'PublicFeatureFlag', key: 'auto_pods', enabled: autoPods },
        ...off.map((key) => ({ __typename: 'PublicFeatureFlag', key, enabled: false })),
      ],
    },
  },
});

/** The studio's own option links (not Help, Gig Jobs or Earn), in page order. */
const optionLinks = () => screen.queryAllByTestId(/^studio-option-item-/);

describe('StudioOptionsPage', () => {
  it('lists every Host option under its group, as a link with its hint, then MCP, Help, Gig Jobs and Earn', async () => {
    renderWithProviders(<StudioOptionsPage mode="HOST" />, {
      mocks: [flagsMock(false)],
      user: partnerUser({ roles: ['USER', 'HOST'] }),
    });

    expect(await screen.findByRole('heading', { name: 'Host Options' })).toBeTruthy();
    // Every Host option but Auto Pods (flag off) — Host Share and Your Categories included.
    const expected = STUDIO_OPTION_LIST.HOST.filter((option) => !option.autoPods);
    await screen.findByText('Start a new pod in a few steps');
    expect(optionLinks().map((link) => link.getAttribute('href'))).toEqual([
      ...expected.map((o) => o.portal),
      '/mcp', '/faqs', '/support', '/policies', '/gigs', '/gigs/new', '/gigs/mine', '/earn',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Insights', 'Pods', 'Requests', 'Profile', 'Finance', 'AI assistant', 'Help', 'Gig Jobs', 'Earn']);
    expect(screen.getByTestId('studio-option-item-publish').textContent).toContain('Publish Your Host Page');
    expect(screen.queryByText('Auto Pods')).toBeNull();
  });

  it('gives every row an info button that explains it', async () => {
    renderWithProviders(<StudioOptionsPage mode="HOST" />, {
      mocks: [flagsMock(false)],
      user: partnerUser({ roles: ['USER', 'HOST'] }),
    });
    const info = await screen.findByRole('button', { name: 'About Draft Pods' });
    fireEvent.mouseOver(info);
    expect(await screen.findByText(/Pods you started but did not publish. Drafts from Create a Pod/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^About / })).toHaveLength(optionLinks().length);
  });

  it('adds Auto Pods while the auto_pods flag is on', async () => {
    renderWithProviders(<StudioOptionsPage mode="CLUB" />, {
      mocks: [flagsMock(true)],
      user: partnerUser({ roles: ['USER', 'CLUB_ADMIN'] }),
    });

    expect(await screen.findByText('Auto Pods')).toBeTruthy();
    expect(screen.getByTestId('studio-option-item-auto-pods').getAttribute('href')).toBe('/club-admin/auto-pods');
  });

  it('leaves out an option whose Studio flag is switched off', async () => {
    renderWithProviders(<StudioOptionsPage mode="HOST" />, {
      mocks: [flagsMock(false, ['studio_host_drafts', 'app_studio_host_banners'])],
      user: partnerUser({ roles: ['USER', 'HOST'] }),
    });

    await screen.findByText('Start a new pod in a few steps');
    expect(await screen.findByRole('heading', { name: 'Host Options' })).toBeTruthy();
    await screen.findByTestId('studio-option-item-requested');
    expect(screen.queryByTestId('studio-option-item-drafts')).toBeNull();
    // An app-only flag never hides an option in the Partner console.
    expect(screen.getByTestId('studio-option-item-banners')).toBeTruthy();
  });

  it('lists nothing for a studio the user does not hold', async () => {
    renderWithProviders(<StudioOptionsPage mode="ECOMM" />, {
      mocks: [flagsMock(true)],
      user: partnerUser({ roles: ['USER', 'HOST'] }),
    });

    expect(await screen.findByRole('heading', { name: 'Brand Options' })).toBeTruthy();
    expect(optionLinks()).toHaveLength(0);
  });

  it('opens Venue Options on the remembered venue, and remembers a new pick', async () => {
    localStorage.setItem(SELECTED_VENUE_KEY, 'v-2');
    renderWithProviders(<StudioOptionsPage mode="VENUE" />, {
      mocks: [flagsMock(false), venuesMock([venue('v-1', 'Rooftop'), venue('v-2', 'Garden')])],
      user: partnerUser({ roles: ['USER', 'VENUE_OWNER'] }),
    });

    const select = await screen.findByRole('combobox');
    expect(select.textContent).toContain('Garden');
    expect(screen.getByText('Every venue option opens for this venue')).toBeTruthy();

    fireEvent.mouseDown(select);
    fireEvent.click(await screen.findByRole('option', { name: /Rooftop/ }));
    expect(localStorage.getItem(SELECTED_VENUE_KEY)).toBe('v-1');
    expect(screen.getByRole('combobox').textContent).toContain('Rooftop');
    expect(screen.getByTestId('studio-option-item-fees').getAttribute('href')).toBe('/venues/fees');
  });

  it('lists nothing while nobody is signed in', async () => {
    renderWithProviders(<StudioOptionsPage mode="HOST" />, { mocks: [flagsMock(false)] });
    expect(await screen.findByRole('heading', { name: 'Host Options' })).toBeTruthy();
    expect(optionLinks()).toHaveLength(0);
  });

  it('shows the server message when the venue owner’s venues cannot be read', async () => {
    renderWithProviders(<StudioOptionsPage mode="VENUE" />, {
      mocks: [flagsMock(false), { request: { query: MY_VENUES, variables: {} }, error: new Error('Venues are unavailable') }],
      user: partnerUser({ roles: ['USER', 'VENUE_OWNER'] }),
    });
    expect(await screen.findByText('Venues are unavailable')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('invites a venue owner with no venue to add one', async () => {
    renderWithProviders(<StudioOptionsPage mode="VENUE" />, {
      mocks: [flagsMock(false), venuesMock([])],
      user: partnerUser({ roles: ['USER', 'VENUE_OWNER'] }),
    });

    expect(await screen.findByText('You have no venues yet.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add a venue' }).getAttribute('href')).toBe('/register-venue/new');
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
