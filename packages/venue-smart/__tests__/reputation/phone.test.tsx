import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import { VenueSmartReputation } from '../../src/reputation';
import { makeHost, mountFloor } from '../common/floor';
import { asPhone } from '../common/phoneWidth';
import { appSettings } from '../insights/insightFixtures';
import { ALL_FLAGS, dashboard, m, mountReputation, sentAs, settings, settingsAnswer, statusAnswer, VENUE, type SentOperation } from './reputationFixtures';

beforeEach(asPhone);
afterEach(() => vi.unstubAllGlobals());

const Bar = ({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) => <div data-testid={testId}>{children}</div>;

describe('Reviews & ratings on a phone', () => {
  it('splits the figures into a card of QR scans and a card of complaints', async () => {
    mountReputation({ answers: { VenueReputationDashboard: dashboard() } });
    const scans = await screen.findByTestId('reputation-scan-card');
    expect(within(scans).getByRole('heading', { name: 'QR scans' })).toBeInTheDocument();
    expect(within(scans).getByTestId('reputation-feedback-clicks')).toHaveTextContent('9');
    expect(within(scans).getByText(/Not every one of them posts a review/)).toBeInTheDocument();
    expect(within(scans).queryByTestId('reputation-complaints-open')).toBeNull();
    const complaints = screen.getByTestId('reputation-complaint-card');
    expect(within(complaints).getByRole('heading', { name: 'Open complaints' })).toBeInTheDocument();
    expect(within(complaints).getByTestId('reputation-complaints-resolved')).toHaveTextContent('Resolved3');
  });

  it('lays the settings on the page with the two switches together, and saves from the host’s pinned bar', async () => {
    const sent: SentOperation[] = [];
    const host = makeHost();
    mountFloor(
      <PinnedActionProvider bar={Bar}>
        <VenueSmartReputation venueId={VENUE} {...host} sectionTab={{ value: 'settings', onChange: vi.fn() }} />
      </PinnedActionProvider>,
      {
        flags: ALL_FLAGS,
        sent,
        answers: {
          PublicAppSettings: appSettings,
          VenueReputationSettings: settingsAnswer(),
          VenueReputationGoogleStatus: statusAnswer(),
          VenueReputationSaveSettings: m({ saveVenueReputationSettings: settings() }),
        },
      },
    );
    const switches = await screen.findByTestId('reputation-settings-switches');
    expect(within(switches).getAllByRole('switch')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();
    const bar = screen.getByTestId('reputation-settings-bar');
    expect(screen.getByTestId('reputation-settings-form').contains(bar)).toBe(true);
    fireEvent.click(within(bar).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationSaveSettings')).toHaveLength(1);
  });
});
