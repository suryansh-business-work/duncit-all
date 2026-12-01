/** Emails > Mail Preferences: both channels' tabs, the report, the change log and the row that opens in full. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router';
import { searchRows } from '../mocks/table-stub';
import {
  mailPreferenceAnalyticsMock,
  mailPreferenceDetailMock,
  mailPreferenceLogsMock,
  makeMailPreferenceAnalytics,
  makeMailPreferenceDetail,
  makeMailPreferenceLogRow,
  makeWaPreferenceDetail,
  makeWaPreferenceLogRow,
  waPreferenceDetailMock,
  waPreferenceLogsMock,
} from '../mocks/mail-preference.mock';
import { renderWithProviders } from '../testkit';

vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../mocks/table-stub')).StubTable,
}));

import MailPreferencesPage from '../../src/pages/mail-preferences-page';

function Address() {
  const { search } = useLocation();
  return <output>{search}</output>;
}

const page = (
  <>
    <MailPreferencesPage />
    <Address />
  </>
);

const mail = makeMailPreferenceLogRow({ user_name: 'Asha Rao' });
const wa = makeWaPreferenceLogRow({ user_name: 'Ravi Nair' });

const MOCKS = [
  mailPreferenceAnalyticsMock(),
  mailPreferenceLogsMock([mail]),
  mailPreferenceDetailMock('mpl1', makeMailPreferenceDetail({ log: mail })),
  waPreferenceLogsMock([wa]),
  waPreferenceDetailMock('wpl1', makeWaPreferenceDetail({ log: wa })),
];

describe('the page', () => {
  it('opens on email and keeps the channel picked in the address', async () => {
    renderWithProviders(page, { mocks: MOCKS });
    expect(screen.getByRole('heading', { level: 1, name: 'Mail Preference Analytics' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Email' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('row-mpl1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    expect(await screen.findByTestId('row-wpl1')).toHaveTextContent('919876543210');
    expect(screen.queryByTestId('row-mpl1')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('whatsapp');
  });

  it('opens straight on WhatsApp from a link to it', async () => {
    renderWithProviders(page, { mocks: MOCKS, initialEntries: ['/emails/mail-preferences?selectedtab=whatsapp'] });
    expect(await screen.findByTestId('row-wpl1')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'WhatsApp' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Who has switched WhatsApp messages off or back on, from where, and why.')).toBeInTheDocument();
  });

  it('falls back to email for a tab that does not exist', async () => {
    renderWithProviders(page, { mocks: MOCKS, initialEntries: ['/emails/mail-preferences?selectedtab=sms'] });
    expect(await screen.findByTestId('row-mpl1')).toBeInTheDocument();
  });
});

describe('email', () => {
  it('opens the change a row was clicked on, and closes it again', async () => {
    renderWithProviders(page, { mocks: MOCKS });
    expect(screen.queryByText('Preference change')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'open-mpl1' }));

    const drawer = within(await screen.findByRole('dialog'));
    expect(await drawer.findByText('Asha Rao · asha@example.com')).toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('re-reads the report for the range that is picked', async () => {
    renderWithProviders(page, {
      mocks: [
        ...MOCKS,
        mailPreferenceAnalyticsMock(
          makeMailPreferenceAnalytics({
            range_days: 90,
            people_opted_out: 41,
            people_opted_out_all: 7,
            opt_outs: 63,
            opt_ins: 9,
            by_category: [{ category: 'marketing', opted_out_now: 40, opt_outs: 63, opt_ins: 9 }],
            by_source: [{ key: 'MWEB', count: 58 }],
          }),
        ),
      ],
    });
    expect(await screen.findByText('18')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Range/ }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('Last 90 days'));

    expect(await screen.findByText('63')).toBeInTheDocument();
  });

  it('says where the changes were made, each surface by its name', async () => {
    renderWithProviders(page, {
      mocks: [
        mailPreferenceAnalyticsMock(
          makeMailPreferenceAnalytics({ by_source: [{ key: 'MWEB', count: 8 }, { key: 'NATIVE', count: 2 }] }),
        ),
        mailPreferenceLogsMock([]),
      ],
    });
    const heading = await screen.findByText('Where the change was made');
    const card = within(heading.parentElement as HTMLElement);
    expect(card.getByText('Mobile web').parentElement).toHaveTextContent('Mobile web8');
    expect(card.getByText('Mobile app').parentElement).toHaveTextContent('Mobile app2');
    expect(screen.queryByText('No changes in this range.')).not.toBeInTheDocument();
  });

  it('draws zeroes, not blanks, while the report has not arrived', async () => {
    renderWithProviders(page, { mocks: [mailPreferenceLogsMock([])] });
    expect(await screen.findByText('Nobody has changed their mail preferences yet.')).toBeInTheDocument();
    expect(screen.getAllByText('0')).toHaveLength(4);
    expect(screen.getByText('No changes in this range.')).toBeInTheDocument();
  });

  it('searches the log by sending the words to the server', async () => {
    const asked: (string | undefined)[] = [];
    const logs = mailPreferenceLogsMock([mail]);
    renderWithProviders(page, {
      mocks: [
        mailPreferenceAnalyticsMock(),
        {
          ...logs,
          request: {
            ...logs.request,
            variables: (vars: { query?: { search?: string } }) => {
              asked.push(vars.query?.search);
              return true;
            },
          },
        },
      ],
    });
    await screen.findByTestId('row-mpl1');
    const found = await searchRows('asha@example.com');
    expect(found?.total).toBe(1);
    expect(asked).toContain('asha@example.com');
  });
});

describe('WhatsApp', () => {
  const whatsapp = { mocks: MOCKS, initialEntries: ['/?selectedtab=whatsapp'] };

  it('opens the change a row was clicked on, and closes it again', async () => {
    renderWithProviders(page, whatsapp);
    fireEvent.click(await screen.findByRole('button', { name: 'open-wpl1' }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(await drawer.findByText('Ravi Nair · 919876543210')).toBeInTheDocument();
    fireEvent.click(drawer.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says so when no number ever changed anything', async () => {
    renderWithProviders(page, { ...whatsapp, mocks: [waPreferenceLogsMock([])] });
    expect(await screen.findByText('Nobody has changed their WhatsApp preferences yet.')).toBeInTheDocument();
  });
});
