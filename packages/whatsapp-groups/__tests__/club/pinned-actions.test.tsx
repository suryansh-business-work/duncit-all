import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { PinnedActionProvider } from '@duncit/ui/pinned-action';
import { renderWithProviders } from '../testkit';
import PreviewCard from '../../src/club/PreviewCard';
import { FollowerMessageCard } from '../../src/club/follower-message';

// Sending asks first; the app shell provides that dialog, which is not under test here.
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), useConfirm: () => vi.fn() }));

const Bar = ({ children, testId }: Readonly<{ children: ReactNode; testId: string }>) => <div data-testid={testId}>{children}</div>;

const pinned = (ui: React.ReactElement) => renderWithProviders(<PinnedActionProvider bar={Bar}>{ui}</PinnedActionProvider>);

describe('the club WhatsApp main actions', () => {
  it('put the test send on the host’s pinned bar', () => {
    pinned(<PreviewCard clubId="c1" canTest />);
    expect(within(screen.getByTestId('club-wa-test-bar')).getByTestId('club-wa-send-test')).toBeInTheDocument();
  });

  it('put the follower update’s send on the bar, still inside its form', () => {
    pinned(<FollowerMessageCard clubId="c1" lastSentAt={null} />);
    const send = within(screen.getByTestId('club-wa-follower-bar')).getByTestId('club-wa-follower-message-send');
    expect(send.closest('form')).toBe(screen.getByTestId('club-wa-follower-message'));
  });

  it('stay where they stand where no host pins, as on the consoles', () => {
    renderWithProviders(<PreviewCard clubId="c1" canTest />);
    expect(screen.queryByTestId('club-wa-test-bar')).not.toBeInTheDocument();
    expect(screen.getByTestId('club-wa-send-test')).toBeInTheDocument();
  });
});
