import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { CAMPAIGN_PAGE_SIZE, CampaignHistory, type PersonCampaign } from '../src';
import { at, campaignsMock, event, eventsMock, failing, mount, page, personCampaign, recipient, refused, shown, source, summary, summaryMock } from './fixtures';

const open = (mocks: MockedResponse[]) => mount(<CampaignHistory source={source} />, mocks);
const row = (id = 'r1') => within(screen.getByTestId(`campaign-row-${id}`));
const titles = () => screen.getAllByRole('heading', { level: 3 }).map((one) => one.querySelector('.MuiTypography-subtitle2')?.textContent);

const named = (count: number, from = 1): PersonCampaign[] => Array.from({ length: count }, (_, index) => personCampaign({ id: `r${from + index}`, campaign_id: `c${from + index}`, title: `Campaign ${from + index}` }));

describe('a person’s campaigns', () => {
  it('are read with their figures, and what they did with one only once it is opened', async () => {
    const asked: string[] = [];
    const events = eventsMock([event(), event({ id: 'e2', kind: 'CLICKED', source: 'LINK', at: at(6), url: 'https://duncit.com/pods' })]);
    open([
      campaignsMock(page([personCampaign({ recipient: recipient({ opened_at: at(5), open_count: 1, clicked_at: at(6), click_count: 1 }) })])),
      summaryMock(summary()),
      { ...events, result: () => { asked.push('events'); return events.result as Extract<MockedResponse['result'], object>; } },
    ]);
    expect(screen.getByRole('status', { name: 'Loading campaigns…' })).toBeInTheDocument();
    expect(await screen.findByText('Weekend pods')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-summary-campaigns')).toHaveTextContent('Campaigns4');
    expect(asked).toEqual([]);

    fireEvent.click(row().getByRole('button'));
    expect(row().getByRole('status', { name: 'Loading what they did…' })).toBeInTheDocument();
    const steps = within(await row().findByTestId('campaign-timeline')).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      expect.stringContaining('Sent'),
      expect.stringContaining('Delivered'),
      `Opened${shown(at(5))}Known from the open pixel`,
      `Clicked a link${shown(at(6))}https://duncit.com/pods`,
    ]);
    expect(row().getByRole('region', { name: 'Links they clicked' })).toHaveTextContent('Clicked once');
    expect(asked).toEqual(['events']);
  });

  it('are narrowed to one channel, and back', async () => {
    const whatsapp = personCampaign({ id: 'r2', channel: 'WHATSAPP', title: 'Diwali offer', recipient: recipient({ id: 'r2' }) });
    open([
      // Asked again on the way back to all of them.
      { ...campaignsMock(page([personCampaign(), whatsapp])), maxUsageCount: 2 },
      campaignsMock(page([whatsapp]), ['WHATSAPP']),
      campaignsMock(page([]), ['EMAIL']),
      summaryMock(summary()),
    ]);
    await screen.findByText('Weekend pods');
    fireEvent.click(screen.getByTestId('campaign-filter-WHATSAPP'));
    await waitFor(() => expect(titles()).toEqual(['Diwali offer']));
    // The figures are of every channel, whichever is shown.
    expect(screen.getByTestId('campaign-summary-campaigns')).toHaveTextContent('Campaigns4');
    fireEvent.click(screen.getByTestId('campaign-filter-EMAIL'));
    expect(await screen.findByText('No campaigns on this channel')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('campaign-filter-ALL'));
    expect(await screen.findByText('Weekend pods')).toBeInTheDocument();
  });

  it('come a page at a time, each campaign once even when a new one pushed it along', async () => {
    const first = named(CAMPAIGN_PAGE_SIZE);
    // A campaign that started meanwhile moved the last of the first page onto the second.
    const second = [first[CAMPAIGN_PAGE_SIZE - 1], ...named(2, CAMPAIGN_PAGE_SIZE + 1)];
    open([
      campaignsMock(page(first, { total: 22 })),
      campaignsMock(page(second, { total: 23, page: 2 }), null, 2),
      summaryMock(summary()),
    ]);
    await screen.findByText('Campaign 1');
    expect(screen.getByText('Showing 20 of 22')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('campaign-load-more'));
    expect(await screen.findByText('Campaign 22')).toBeInTheDocument();
    expect(titles()).toEqual(named(22).map((one) => one.title));
    expect(screen.getByText('Showing 22 of 23')).toBeInTheDocument();
    expect(screen.queryByTestId('campaign-load-more')).toBeNull();
  });

  it('keep what is shown when the next page fails, and can be asked for it again', async () => {
    const second = campaignsMock(page(named(1, 21), { total: 21, page: 2 }), null, 2);
    open([campaignsMock(page(named(CAMPAIGN_PAGE_SIZE), { total: 21 })), failing(second, new Error('Failed to fetch')), second, summaryMock(summary())]);
    await screen.findByText('Campaign 1');
    fireEvent.click(screen.getByTestId('campaign-load-more'));
    expect(await screen.findByText(/Unable to connect to server/)).toBeInTheDocument();
    expect(screen.getByText('Campaign 20')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('campaign-load-more'));
    expect(await screen.findByText('Campaign 21')).toBeInTheDocument();
    expect(screen.queryByText(/Unable to connect to server/)).toBeNull();
  });

  it('say why they could not be loaded, and are read again with the figures', async () => {
    const campaigns = campaignsMock(page([personCampaign()]));
    const figures = summaryMock(summary());
    open([failing(campaigns, new Error('The database is resting')), failing(figures, new Error('So are the figures')), campaigns, figures]);
    expect(await screen.findByText('The database is resting')).toBeInTheDocument();
    expect(await screen.findByText('The figures could not be loaded.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Weekend pods')).toBeInTheDocument();
    expect(await screen.findByTestId('campaign-summary-campaigns')).toHaveTextContent('Campaigns4');
    expect(screen.queryByText('The database is resting')).toBeNull();
  });

  it('are not shown to somebody the server refuses', async () => {
    open([refused(campaignsMock(page([]))), refused(summaryMock(summary()))]);
    expect(await screen.findByText('You cannot see this person’s campaigns')).toBeInTheDocument();
    expect(screen.queryByText('Access Denied')).toBeNull();
  });
});

describe('what they did with one', () => {
  it('can be asked for again when it could not be read', async () => {
    const events = eventsMock([event()]);
    open([campaignsMock(page([personCampaign()])), summaryMock(summary()), failing(events, new Error('That campaign is not one of theirs')), events]);
    fireEvent.click(await screen.findByRole('button', { name: /Weekend pods/ }));
    expect(await row().findByRole('alert')).toHaveTextContent('That campaign is not one of theirs');
    fireEvent.click(row().getByRole('button', { name: 'Try again' }));
    expect(await row().findByTestId('campaign-timeline')).toHaveTextContent('Opened');
  });

  it('is not asked of somebody who was left out', async () => {
    open([campaignsMock(page([personCampaign({ recipient: recipient({ status: 'SKIPPED', reason_code: 'NO_EMAIL', address: '', sent_at: null }) })])), summaryMock(summary())]);
    fireEvent.click(await screen.findByRole('button', { name: /Weekend pods/ }));
    expect(row().getByText('Left out: No email address.')).toBeInTheDocument();
    expect(row().queryByText('Everything they did')).toBeNull();
    expect(row().queryByRole('status')).toBeNull();
  });
});
