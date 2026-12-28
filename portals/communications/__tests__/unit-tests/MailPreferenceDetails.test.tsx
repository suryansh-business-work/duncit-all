/** The details drawer a row opens: what, who, where, how and why — and what it says when there is nothing to show. */
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MailPreferenceDetails, WaPreferenceDetails } from '../../src/pages/mail-preferences-page/details';
import { MAIL_PREFERENCE_LOG_DETAIL, WA_PREFERENCE_LOG_DETAIL } from '../../src/pages/mail-preferences-page/queries';
import {
  mailPreferenceDetailMock,
  makeMailPreferenceDetail,
  makeMailPreferenceLogRow,
  makeWaPreferenceDetail,
  makeWaPreferenceLogRow,
  waPreferenceDetailMock,
} from '../mocks/mail-preference.mock';
import { renderWithProviders } from '../testkit';

const openMail = (detail: ReturnType<typeof makeMailPreferenceDetail> | null, onClose = vi.fn()) => {
  renderWithProviders(<MailPreferenceDetails id="mpl1" onClose={onClose} />, {
    mocks: [mailPreferenceDetailMock('mpl1', detail)],
  });
  return onClose;
};

const openWa = (detail: ReturnType<typeof makeWaPreferenceDetail> | null) =>
  renderWithProviders(<WaPreferenceDetails id="wpl1" onClose={vi.fn()} />, {
    mocks: [waPreferenceDetailMock('wpl1', detail)],
  });

/** The value beside one of the drawer's labels. */
const fact = async (label: string) => (await screen.findByText(label)).parentElement as HTMLElement;

const failing = (query: MockedResponse['request']['query'], id: string): MockedResponse => ({
  request: { query, variables: { id } },
  error: new Error('network down'),
});

describe('an email change', () => {
  it('stays shut with no row picked, and asks the server for nothing', () => {
    renderWithProviders(<MailPreferenceDetails id={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
    expect(screen.queryByText('Preference change')).not.toBeInTheDocument();
  });

  it('shows it is loading, then every part of the change', async () => {
    openMail(
      makeMailPreferenceDetail({
        log: makeMailPreferenceLogRow({ trigger: 'UNSUBSCRIBE_LINK', reason: 'NOT_RELEVANT' }),
      }),
    );
    expect(screen.getByRole('progressbar', { name: /loading/i })).toBeInTheDocument();
    expect(screen.queryByText('This change no longer exists.')).not.toBeInTheDocument();

    expect(await fact('Who')).toHaveTextContent('Asha Rao · asha@example.com');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(await fact('What changed')).toHaveTextContent('MarketingOpted out');
    expect(await fact('When')).toHaveTextContent(/2026/);
    expect(await fact('Where')).toHaveTextContent('Mobile web · mweb.duncit.com');
    expect(await fact('How')).toHaveTextContent('The unsubscribe link in an email');
    expect(await fact('Why')).toHaveTextContent('Not useful to me');
    expect(screen.queryByText('Came from')).not.toBeInTheDocument();
  });

  it('shows the words they agreed to, and no such line when none were kept', async () => {
    const wording = 'Send me offers and news by email.';
    openMail(makeMailPreferenceDetail({ log: makeMailPreferenceLogRow({ enabled: true, wording }) }));
    expect(await fact('Agreed to')).toHaveTextContent(wording);
    cleanup();
    openMail(makeMailPreferenceDetail());
    await fact('Who');
    expect(screen.queryByText('Agreed to')).not.toBeInTheDocument();
  });

  it('names the campaign it came from', async () => {
    const log = makeMailPreferenceLogRow({ ref_kind: 'campaign', ref_id: 'diwali', ref_name: 'Diwali pods' });
    openMail(makeMailPreferenceDetail({ log }));
    expect(await fact('Came from')).toHaveTextContent('Campaign “Diwali pods”');
  });

  it('names the email template it came from', async () => {
    openMail(
      makeMailPreferenceDetail({
        log: makeMailPreferenceLogRow({ ref_kind: 'template', ref_id: 'pod-reminder', ref_name: 'pod-reminder' }),
      }),
    );
    expect(await fact('Came from')).toHaveTextContent('Email template “pod-reminder”');
  });

  it('says "Not given" when they were asked why and did not say', async () => {
    openMail(makeMailPreferenceDetail());
    expect(await fact('Why')).toHaveTextContent('Not given');
  });

  it('says "Not recorded" for a change from before any of it was kept, and no time when there is none', async () => {
    openMail(
      makeMailPreferenceDetail({
        log: makeMailPreferenceLogRow({ user_name: '', trigger: '', source: '', source_detail: '', created_at: null }),
      }),
    );
    expect(await fact('Who')).toHaveTextContent(/^Whoasha@example\.com$/);
    expect(await fact('Where')).toHaveTextContent('Not recorded');
    expect(await fact('How')).toHaveTextContent('Not recorded');
    expect(await fact('Why')).toHaveTextContent('Not recorded');
    expect(await fact('When')).toHaveTextContent('—');
  });

  it('has no why for switching something back on', async () => {
    openMail(makeMailPreferenceDetail({ log: makeMailPreferenceLogRow({ enabled: true }) }));
    expect(await fact('What changed')).toHaveTextContent('MarketingOpted back in');
    expect(await fact('Why')).toHaveTextContent('—');
  });

  it('shows what they receive now', async () => {
    openMail(makeMailPreferenceDetail());
    const section = (await screen.findByRole('heading', { name: 'What they receive now' })).parentElement as HTMLElement;
    // A state, not something they did: a category they never touched is simply on.
    expect(within(section).getByText('Marketing · Off')).toBeInTheDocument();
    expect(within(section).getByText('Payments · On')).toBeInTheDocument();
  });

  it('lists every change they made and marks the one that is open', async () => {
    const log = makeMailPreferenceLogRow();
    openMail(
      makeMailPreferenceDetail({
        log,
        history: [
          log,
          makeMailPreferenceLogRow({ id: 'mpl0', category: 'notification', enabled: true, trigger: 'SIGNUP', source: 'NATIVE', source_detail: 'ios' }),
        ],
      }),
    );
    const items = within(await screen.findByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('This change')).toBeInTheDocument();
    expect(items[0]).toHaveTextContent('Mobile web · mweb.duncit.com · One switch in settings');
    expect(within(items[1]).queryByText('This change')).not.toBeInTheDocument();
    expect(items[1]).toHaveTextContent('ActivityOpted back in');
    expect(items[1]).toHaveTextContent('iOS app · The box on the sign-up form');
  });

  it('says the change is gone when the server has none', async () => {
    openMail(null);
    expect(await screen.findByText('This change no longer exists.')).toBeInTheDocument();
    expect(screen.queryByText('Could not load this change.')).not.toBeInTheDocument();
    expect(screen.queryByText('Who')).not.toBeInTheDocument();
  });

  it('says it could not load, and not that the change is gone, when the request fails', async () => {
    renderWithProviders(<MailPreferenceDetails id="mpl1" onClose={vi.fn()} />, {
      mocks: [failing(MAIL_PREFERENCE_LOG_DETAIL, 'mpl1')],
    });
    expect(await screen.findByText('Could not load this change.')).toBeInTheDocument();
    expect(screen.queryByText('This change no longer exists.')).not.toBeInTheDocument();
  });

  it('is a dialog named by its heading, and its close button closes it', async () => {
    const onClose = openMail(makeMailPreferenceDetail());
    expect(await screen.findByRole('heading', { name: 'Preference change' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never claims the change is gone while it slides shut', async () => {
    function Host() {
      const [id, setId] = useState<string | null>('mpl1');
      return <MailPreferenceDetails id={id} onClose={() => setId(null)} />;
    }
    renderWithProviders(<Host />, { mocks: [mailPreferenceDetailMock('mpl1', makeMailPreferenceDetail())] });
    await fact('Who');
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(screen.queryByText('This change no longer exists.')).not.toBeInTheDocument();
  });
});

describe('a WhatsApp change', () => {
  it('belongs to a number, and an email message is never behind it', async () => {
    openWa(makeWaPreferenceDetail({ log: makeWaPreferenceLogRow({ trigger: 'REPLY_KEYWORD', source: 'SERVER', source_detail: '' }) }));
    expect(await fact('Who')).toHaveTextContent('Asha Rao · 919876543210');
    expect(await fact('What changed')).toHaveTextContent('OffersOpted out');
    expect(await fact('Where')).toHaveTextContent('Duncit server');
    expect(await fact('How')).toHaveTextContent('A STOP or START reply on WhatsApp');
    expect(await fact('Why')).toHaveTextContent('Not given');
    expect(screen.queryByText('Came from')).not.toBeInTheDocument();
  });

  it('stays shut with no row picked', () => {
    renderWithProviders(<WaPreferenceDetails id={null} onClose={vi.fn()} />);
    expect(screen.queryByText('Preference change')).not.toBeInTheDocument();
  });

  it('lists the history of the number', async () => {
    const log = makeWaPreferenceLogRow();
    openWa(makeWaPreferenceDetail({ log, history: [log, makeWaPreferenceLogRow({ id: 'wpl0', enabled: true, trigger: '', source: '', source_detail: '' })] }));
    const items = within(await screen.findByRole('list')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Android app · One switch in settings');
    expect(items[1]).toHaveTextContent('Not recorded · Not recorded');
  });

  it('says the change is gone, or that it could not load', async () => {
    const gone = openWa(null);
    expect(await screen.findByText('This change no longer exists.')).toBeInTheDocument();
    gone.unmount();

    renderWithProviders(<WaPreferenceDetails id="wpl1" onClose={vi.fn()} />, {
      mocks: [failing(WA_PREFERENCE_LOG_DETAIL, 'wpl1')],
    });
    expect(await screen.findByText('Could not load this change.')).toBeInTheDocument();
  });
});
