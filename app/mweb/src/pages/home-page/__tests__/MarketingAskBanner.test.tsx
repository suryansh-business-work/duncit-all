/** The one-time ask about offers and news on Home: when it shows, where it goes and how it stays closed. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import { opLink } from '../../../__tests__/op-link';
import MarketingAskBanner from '../MarketingAskBanner';

vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, warn: vi.fn() } } };
});

const unanswered = { __typename: 'MarketingConsent', channel: 'EMAIL', reachable: true, enabled: true, agreed: false, agreed_at: null };
const KEY = 'duncit_marketing_ask_dismissed:u1';

function mount(rows: unknown[] = [unanswered], userId: string | undefined = 'u1') {
  const asked = vi.fn((_vars: unknown) => ({ myMarketingConsents: rows }));
  const ops = opLink({ MyMarketingConsents: asked });
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} link={ops.link}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<MarketingAskBanner userId={userId} />} />
          <Route path="/account/marketing-preference" element={<div>preference page</div>} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
  return asked;
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('MarketingAskBanner', () => {
  it('asks while a channel is on with no answer, and opens the choice', async () => {
    mount();
    expect(await screen.findByText('Choose how Duncit may send you offers and news.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }));
    expect(screen.getByText('preference page')).toBeInTheDocument();
  });

  it('shows nothing once every channel is answered', async () => {
    const asked = mount([{ ...unanswered, agreed: true }]);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(screen.queryByTestId('marketing-ask-banner')).not.toBeInTheDocument();
  });

  it('asks nothing of a visitor', () => {
    const asked = mount([unanswered], '');
    expect(screen.queryByTestId('marketing-ask-banner')).not.toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('closes for good, and asks the server nothing the next time', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId('marketing-ask-banner')).not.toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBe('1');
    const again = mount();
    expect(again).not.toHaveBeenCalled();
  });

  it('still closes on a browser that blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId('marketing-ask-banner')).not.toBeInTheDocument();
    expect(logs.mWeb.warn).toHaveBeenCalledWith('MarketingAskBanner', 'rememberDismissal', expect.anything());
  });
});
