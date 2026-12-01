import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import {
  campaignRecipientMock,
  createAudienceFromCampaignMock,
  makeCampaign,
  makeCampaignEvent,
  makeCampaignRecipient,
  makeCampaignStats,
  recipientsCsvMock,
} from '../mocks';
import { __setTableRows } from './table-mock';

const fetchMock = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchMock.calls.push(args);
      return mock.useApolloTableFetch();
    },
  };
});
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
const files = vi.hoisted(() => ({ downloadTextFile: vi.fn() }));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), ...files }));

import RecipientsTab from '../../src/pages/campaigns/detail/recipients/RecipientsTab';
import { CAMPAIGN_RECIPIENTS_CSV, type CampaignRow } from '../../src/pages/campaigns/queries';

const renderTab = (mocks: MockedResponse[] = [], campaign: CampaignRow = makeCampaign()) => renderCampaigns(<RecipientsTab campaign={campaign} />, { mocks });

/** The variables the table is asked with, beside its own search and paging. */
const asked = () => (fetchMock.calls.at(-1)?.[3] as { extraVariables: Record<string, unknown> }).extraVariables;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const cell = (row: HTMLElement, field: string) => within(row).getByTestId(`cell-${field}`);

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  vi.clearAllMocks();
});

describe('a campaign’s people', () => {
  it('say who they are, whether it reached them and what they did', async () => {
    __setTableRows([
      makeCampaignRecipient(),
      makeCampaignRecipient({ id: 'r2', person_type: 'VENUE_LEAD', name: '', address: 'a***@example.com', status: 'SKIPPED', reason_code: 'OPTED_OUT', sent_at: null, opened_at: null, clicked_at: null, open_count: 0, click_count: 0, conversions: 0, revenue: 0 }),
      makeCampaignRecipient({ id: 'r3', status: 'FAILED', reason: 'Mailbox full', address: '' }),
    ]);
    renderTab();
    const [sent, skipped, failed] = await screen.findAllByTestId('table-row');
    expect(cell(sent, 'name')).toHaveTextContent('Asha Rao');
    expect(cell(sent, 'address')).toHaveTextContent('asha@example.com');
    expect(cell(sent, 'person_type')).toHaveTextContent('Duncit account');
    expect(cell(sent, 'status')).toHaveTextContent('Sent');
    expect(cell(sent, 'reason_code')).toHaveTextContent('—');
    expect(cell(sent, 'open_count')).toHaveTextContent('2');
    expect(cell(sent, 'conversions')).toHaveTextContent('1');
    expect(cell(sent, 'revenue')).toHaveTextContent('₹499.00');
    expect(cell(skipped, 'name')).toHaveTextContent('—');
    expect(cell(skipped, 'person_type')).toHaveTextContent('Venue lead');
    expect(cell(skipped, 'status')).toHaveTextContent('Left out');
    expect(cell(skipped, 'reason_code')).toHaveTextContent('Asked not to get marketing messages');
    expect(cell(failed, 'reason_code')).toHaveTextContent('Mailbox full');
    expect(cell(failed, 'address')).toHaveTextContent('—');
  });

  it('are asked for by campaign and channel, and say so when there are none', async () => {
    renderTab();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nobody here.');
    expect(asked()).toEqual({ channel: 'EMAIL', id: 'c1', which: 'ALL' });
    expect(screen.getByPlaceholderText('Search people')).toBeInTheDocument();
  });

  it.each([
    ['EMAIL', ['unsubscribed_at'], ['delivered_at', 'replied_at', 'dismissed_at', 'cost']],
    ['WHATSAPP', ['delivered_at', 'replied_at', 'unsubscribed_at', 'cost'], ['dismissed_at']],
    ['POPUP', ['dismissed_at'], ['unsubscribed_at', 'replied_at', 'cost']],
  ] as const)('on %s have what that channel reports', async (channel, there, notThere) => {
    __setTableRows([makeCampaignRecipient({ cost: 1.09 })]);
    renderTab([], makeCampaign({ channel }));
    const row = await screen.findByTestId('table-row');
    for (const field of there) expect(cell(row, field)).toBeInTheDocument();
    for (const field of notThere) expect(within(row).queryByTestId(`cell-${field}`)).not.toBeInTheDocument();
  });

  it('on WhatsApp say what each message cost', async () => {
    __setTableRows([makeCampaignRecipient({ cost: 1.09 })]);
    renderTab([], makeCampaign({ channel: 'WHATSAPP' }));
    expect(cell(await screen.findByTestId('table-row'), 'cost')).toHaveTextContent('₹1.09');
  });
});

describe('showing some of them', () => {
  it('asks again for what was picked, and says how many that is where it is known', async () => {
    renderTab([], makeCampaign({ stats: makeCampaignStats({ opened: 1440 }) }));
    const chips = screen.getByRole('group', { name: 'Show' });
    expect(within(chips).getByRole('button', { name: 'All (1,284)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(chips).getByRole('button', { name: 'Opened (1,440)' }));
    expect(asked()).toEqual({ channel: 'EMAIL', id: 'c1', which: 'OPENED' });
    expect(within(chips).getByRole('button', { name: 'Opened (1,440)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(chips).getByRole('button', { name: 'Not opened' }));
    expect(asked()).toMatchObject({ which: 'NOT_OPENED' });
    await screen.findByTestId('table-empty');
  });

  it('can be downloaded as they are shown', async () => {
    const onRequest = vi.fn();
    renderTab([recipientsCsvMock('"Name"\n"Asha"', { onRequest })]);
    press('Clicked (88)');
    press('Download CSV');
    await waitFor(() => expect(files.downloadTextFile).toHaveBeenCalledWith('"Name"\n"Asha"', 'Diwali offer-clicked.csv', 'text/csv;charset=utf-8'));
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1', which: 'CLICKED' });
  });

  it('says when the file could not be made', async () => {
    renderTab([recipientsCsvMock('', { failWith: 'Too many people' })]);
    press('Download CSV');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('Too many people'));
    expect(files.downloadTextFile).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download CSV' })).toBeEnabled());
  });

  it('does not give an empty file for an answer that never came', async () => {
    renderTab([{ request: { query: CAMPAIGN_RECIPIENTS_CSV, variables: () => true }, result: { data: null } }]);
    press('Download CSV');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('The file could not be made.'));
    expect(files.downloadTextFile).not.toHaveBeenCalled();
  });
});

describe('saving them as an audience', () => {
  const open = async () => {
    press('Clicked (88)');
    press('Save as audience');
    return screen.findByRole('dialog', { name: 'Save as a fixed audience' });
  };

  it('names the list after them, saves it and opens it', async () => {
    const onRequest = vi.fn();
    renderTab([createAudienceFromCampaignMock(undefined, { onRequest })]);
    const dialog = await open();
    expect(dialog).toHaveTextContent('Everybody under “Clicked” in “Diwali offer” is saved as a list that does not change.');
    const name = within(dialog).getByRole('textbox', { name: /Name of the audience/ });
    expect(name).toHaveValue('Diwali offer: Clicked');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as audience' }));
    await waitFor(() => expect(whereabouts()).toBe('/audience/l9'));
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1', which: 'CLICKED', name: 'Diwali offer: Clicked' });
    expect(toasts.notifySuccess).toHaveBeenCalledWith('“Diwali offer: Clicked” saved');
  });

  it('needs a name', async () => {
    renderTab();
    const dialog = await open();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'ab' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as audience' }));
    expect(await within(dialog).findByText('Use at least 3 characters')).toBeInTheDocument();
  });

  it('says why it could not be saved, and stays', async () => {
    renderTab([createAudienceFromCampaignMock(undefined, { failWith: 'Nobody in this campaign fits that' })]);
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as audience' }));
    expect(await within(dialog).findByText('Nobody in this campaign fits that')).toBeInTheDocument();
    expect(whereabouts()).toBe('/page');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('one person', () => {
  const open = async () => {
    fireEvent.click(await screen.findByText('rowclick-0'));
    return screen.findByRole('dialog');
  };

  it('opens on everything they did, in order', async () => {
    const onRequest = vi.fn();
    __setTableRows([makeCampaignRecipient()]);
    renderTab([
      campaignRecipientMock(
        makeCampaignRecipient(),
        [makeCampaignEvent({ id: 'e0', kind: 'OPENED', source: 'PIXEL', url: '', at: '2026-11-20T06:00:00.000Z' }), makeCampaignEvent()],
        { onRequest },
      ),
    ]);
    const drawer = await open();
    expect(within(drawer).getByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument();
    expect(within(drawer).getAllByText('asha@example.com').length).toBeGreaterThan(0);
    expect(await within(drawer).findByTestId('campaign-timeline')).toHaveTextContent('Pune');
    expect(within(drawer).getByTestId('campaign-step-CLICKED')).toBeInTheDocument();
    expect(onRequest).toHaveBeenCalledWith({ channel: 'EMAIL', id: 'c1', recipient_id: 'r1' });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('who was left out says why, and goes by their address when they have no name', async () => {
    const skipped = makeCampaignRecipient({ name: '', status: 'SKIPPED', reason_code: 'OPTED_OUT', sent_at: null, delivered_at: null, opened_at: null, clicked_at: null, open_count: 0, click_count: 0, conversions: 0, revenue: 0 });
    __setTableRows([skipped]);
    renderTab([campaignRecipientMock(skipped, [])]);
    const drawer = await open();
    expect(within(drawer).getByRole('heading', { name: 'asha@example.com', level: 2 })).toBeInTheDocument();
    expect(await within(drawer).findByTestId('campaign-notice')).toHaveTextContent('Asked not to get marketing messages');
  });

  it('says when they cannot be read', async () => {
    __setTableRows([makeCampaignRecipient()]);
    renderTab([campaignRecipientMock(undefined, undefined, { failWith: 'That person is not in this campaign' })]);
    expect(await within(await open()).findByText('That person is not in this campaign')).toBeInTheDocument();
  });
});
