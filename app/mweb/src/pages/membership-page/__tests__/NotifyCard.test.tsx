import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import NotifyCard from '../NotifyCard';
import { opLink, type OpHandler } from '../../../__tests__/op-link';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('../../../components/AddContactPrompt', () => ({
  default: (p: { channel: string; testId: string }) => <div data-testid={p.testId} data-channel={p.channel} />,
}));

const mount = (email: string, subscribed = false, handler?: OpHandler) => {
  const ops = opLink({
    SubscribeMembershipNews: handler ?? (() => ({ subscribeMembershipNews: { __typename: 'MembershipNewsSubscription', id: 's1', email } })),
  });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <NotifyCard email={email} subscribed={subscribed} />
    </MockedProvider>,
  );
  return ops;
};

beforeEach(() => vi.clearAllMocks());

describe('NotifyCard', () => {
  it('offers the add-email step to an account with no address, with no dead button', () => {
    mount('');
    expect(screen.getByTestId('membership-notify-add-email')).toHaveAttribute('data-channel', 'EMAIL');
    expect(screen.queryByTestId('membership-notify-cta')).not.toBeInTheDocument();
    expect(screen.getByText(fallbackT('mweb.membership.notifyNoEmail'))).toBeInTheDocument();
  });

  it('adds the account’s address to the list', async () => {
    mount('asha@example.test');
    expect(screen.getByTestId('membership-notify-email-input')).toHaveValue('asha@example.test');
    fireEvent.click(screen.getByTestId('membership-notify-cta'));
    expect(await screen.findByTestId('membership-notify-done')).toBeInTheDocument();
  });

  it('says so when joining fails, and keeps the button', async () => {
    mount('asha@example.test', false, () => {
      throw new Error('offline');
    });
    fireEvent.click(screen.getByTestId('membership-notify-cta'));
    expect(await screen.findByTestId('membership-notify-error')).toBeInTheDocument();
    expect(screen.getByTestId('membership-notify-cta')).toBeEnabled();
  });

  it('shows somebody already on the list that they are', () => {
    mount('asha@example.test', true);
    expect(screen.getByTestId('membership-notify-done')).toBeInTheDocument();
  });
});
