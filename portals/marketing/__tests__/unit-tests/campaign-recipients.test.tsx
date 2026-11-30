import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { campaignDetailMock, makeCampaignRecipient } from '../mocks';
import { __setTableRows, tableById } from './table-mock';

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

vi.mock('@monaco-editor/react', () => ({ default: () => <div /> }));

import CampaignDetailsDialog from '../../src/pages/marketing-campaigns-page/CampaignDetailsDialog';
import CampaignRecipients from '../../src/pages/marketing-campaigns-page/CampaignRecipients';
import MarketingCampaignForm, { blankMarketingCampaignValues, type CampaignAudienceList } from '../../src/pages/marketing-campaigns-page/marketing-campaign-form';

/** A campaign to a list of CRM leads: how it is picked, and what happened to each lead. */

const LISTS: CampaignAudienceList[] = [
  { id: 'a1', name: 'Pune regulars', kind: 'IN_APP', member_count: 1284 },
  { id: 'c1', name: 'Pune venues', kind: 'CRM', member_count: 40 },
];

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
});

describe('CampaignRecipients', () => {
  const show = () => renderWithProviders(<CampaignRecipients campaignId="camp-1" formatDateTime={(value) => `fmt:${String(value)}`} />);

  it('lists what happened to each lead, and why', async () => {
    __setTableRows([
      makeCampaignRecipient(),
      makeCampaignRecipient({ id: 'r2', name: '', status: 'SKIPPED', reason: 'Every recipient opted out of marketing email', opened_at: null }),
    ]);
    show();
    expect(screen.getByRole('heading', { name: 'Who it was sent to' })).toBeInTheDocument();
    const [sent, skipped] = await screen.findAllByTestId('table-row');
    expect(within(sent).getByTestId('cell-name')).toHaveTextContent('Asha Rao');
    expect(within(sent).getByTestId('cell-email')).toHaveTextContent('a***@example.com');
    expect(within(sent).getByTestId('cell-status')).toHaveTextContent('SENT');
    expect(within(sent).getByTestId('cell-reason')).toHaveTextContent('—');
    expect(within(sent).getByTestId('cell-opened_at')).toHaveTextContent('2026-11-05T00:00:00.000Z');
    expect(within(skipped).getByTestId('cell-name')).toHaveTextContent('—');
    expect(within(skipped).getByTestId('cell-reason')).toHaveTextContent('Every recipient opted out of marketing email');
    expect(fetchMock.calls[0].slice(2, 4)).toEqual(['marketingCampaignRecipientsTable', { extraVariables: { campaign_id: 'camp-1' } }]);
  });

  it('is searched by name, and says so when nobody was written to', async () => {
    show();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('Nobody yet.');
    expect(screen.getByPlaceholderText('Search by name')).toBeInTheDocument();
  });
});

describe('CampaignDetailsDialog', () => {
  const open = (audience_list_id: string | null) =>
    renderWithProviders(
      <CampaignDetailsDialog campaignId="c1" audienceLists={LISTS} busy={false} formatDateTime={String} onClose={vi.fn()} onSend={vi.fn()} onDelete={vi.fn()} />,
      { mocks: [campaignDetailMock({ audience: 'AUDIENCE_LIST', audience_list_id })] },
    );

  it('shows who a campaign to leads went to', async () => {
    __setTableRows([makeCampaignRecipient()]);
    open('c1');
    expect(await screen.findByRole('heading', { name: 'Who it was sent to' })).toBeInTheDocument();
    expect(within(tableById('marketing-campaign-recipients')).getByTestId('cell-name')).toHaveTextContent('Asha Rao');
  });

  it.each([['a1'], ['deleted-list'], [null]])('keeps no row per person for a campaign to %p, so shows none', async (listId) => {
    open(listId);
    expect(await screen.findByTitle('Campaign email')).toBeInTheDocument();
    expect(screen.queryByText('Who it was sent to')).not.toBeInTheDocument();
    expect(fetchMock.calls).toEqual([]);
  });
});

describe('picking the list', () => {
  it('says which lists are of leads, and how many each reaches', async () => {
    renderWithProviders(
      <MarketingCampaignForm
        initialValues={{ ...blankMarketingCampaignValues('EMAIL'), audience: 'AUDIENCE_LIST' }}
        audienceLists={LISTS}
        variables={[]}
        unknownVariables={[]}
        busy={false}
        previewLoading={false}
        errorMessage={null}
        onValuesChange={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    fireEvent.mouseDown(screen.getByLabelText(/Audience list/));
    expect(await screen.findByRole('option', { name: 'Pune regulars · 1,284' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Pune venues · 40 leads' }));
    expect(await screen.findByTestId('campaign-reach')).toHaveTextContent('reaches 40 people');
  });
});
