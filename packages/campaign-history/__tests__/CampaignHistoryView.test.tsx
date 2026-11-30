import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CampaignHistoryView, CampaignSummaryStrip, type CampaignHistoryViewProps } from '../src';
import { at, campaign, mount, personCampaign, recipient, shown, summary } from './fixtures';

const view = (over: Partial<CampaignHistoryViewProps> = {}): CampaignHistoryViewProps => ({
  summary: summary(),
  summaryFailed: false,
  rows: [personCampaign()],
  total: 1,
  loading: false,
  refused: false,
  error: null,
  hasMore: false,
  loadingMore: false,
  moreError: null,
  onLoadMore: vi.fn(),
  onRetry: vi.fn(),
  channel: null,
  onChannel: vi.fn(),
  renderStory: (row) => <p>{`What they did with ${row.title}`}</p>,
  ...over,
});
const show = (over: Partial<CampaignHistoryViewProps> = {}) => {
  const props = view(over);
  return { ...mount(<CampaignHistoryView {...props} />), props };
};
const tile = (id: string) => screen.getByTestId(`campaign-summary-${id}`);
const row = (id = 'r1') => within(screen.getByTestId(`campaign-row-${id}`));

describe('the figures', () => {
  it('say how many campaigns, what came of them and when the last one was', () => {
    show();
    expect(tile('campaigns')).toHaveTextContent('Campaigns43 sent');
    expect(tile('opened')).toHaveTextContent('Opened267% of sent');
    expect(tile('clicked')).toHaveTextContent('Clicked133% of sent');
    expect(tile('unsubscribed')).toHaveTextContent(/^Unsubscribed0$/);
    expect(tile('conversions')).toHaveTextContent(/^Conversions1$/);
    expect(tile('revenue')).toHaveTextContent('Revenue₹1,499.00');
    expect(tile('last')).toHaveTextContent(`Last campaign${shown(at(1))}`);
    expect(screen.getByRole('group', { name: 'This person’s campaigns in a few figures' })).toBeInTheDocument();
  });

  it('are in the money the campaigns are in', () => {
    show({ rows: [personCampaign({ id: 'old', campaign: null }), personCampaign({ campaign: campaign({ stats: { currency: 'AED ' } }) })] });
    expect(tile('revenue')).toHaveTextContent('AED 1,499.00');
  });

  it('claim no share of nothing, and no last campaign before the first', () => {
    show({ summary: summary({ campaigns: 0, sent: 0, opened: 0, clicked: 0, last_at: null, by_channel: [] }), rows: [], total: 0 });
    expect(tile('opened')).toHaveTextContent(/^Opened0$/);
    expect(tile('last')).toHaveTextContent('Last campaign—');
  });

  it('hold their place while they load, and say so when they could not', () => {
    const { unmount } = mount(<CampaignSummaryStrip summary={null} failed={false} />);
    expect(tile('campaigns').querySelector('.MuiSkeleton-root')).not.toBeNull();
    expect(tile('campaigns')).toHaveTextContent(/^Campaigns$/);
    unmount();
    mount(<CampaignSummaryStrip summary={null} failed />);
    expect(screen.getByRole('alert')).toHaveTextContent('The figures could not be loaded.');
    expect(screen.queryByTestId('campaign-summary')).toBeNull();
  });

  it('that were loaded stay when reading them again fails', () => {
    mount(<CampaignSummaryStrip summary={summary()} failed />);
    expect(tile('campaigns')).toHaveTextContent('Campaigns4');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the channels', () => {
  const chip = (name: string) => screen.getByRole('button', { name });

  it('are the ones this person has campaigns on, with how many', () => {
    show();
    const group = within(screen.getByRole('group', { name: 'Show campaigns by channel' }));
    expect(group.getAllByRole('button').map((one) => one.textContent)).toEqual(['All (4)', 'Email (3)', 'WhatsApp (1)']);
    expect(chip('All (4)')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Email (3)')).toHaveAttribute('aria-pressed', 'false');
  });

  it('narrow the list to one, and back to all', () => {
    const { props } = show();
    fireEvent.click(chip('WhatsApp (1)'));
    expect(props.onChannel).toHaveBeenLastCalledWith('WHATSAPP');
    fireEvent.click(chip('All (4)'));
    expect(props.onChannel).toHaveBeenLastCalledWith(null);
  });

  it('say which one is picked', () => {
    show({ channel: 'EMAIL' });
    expect(chip('Email (3)')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('All (4)')).toHaveAttribute('aria-pressed', 'false');
  });

  it('are not offered before the figures are there, or when there is nothing to pick between', () => {
    const { unmount } = show({ summary: null });
    expect(screen.queryByRole('group', { name: 'Show campaigns by channel' })).toBeNull();
    unmount();
    show({ summary: summary({ by_channel: [] }) });
    expect(screen.queryByRole('group', { name: 'Show campaigns by channel' })).toBeNull();
  });
});

describe('the list', () => {
  it('shows each campaign closed: what it was, when, and how far they got', () => {
    show({
      rows: [
        personCampaign({ recipient: recipient({ opened_at: at(5), open_count: 2, clicked_at: at(6), click_count: 1 }) }),
        personCampaign({ id: 'r2', channel: 'WHATSAPP', title: '', recipient: recipient({ id: 'r2', status: 'SKIPPED', reason_code: 'NOT_ON_WHATSAPP', sent_at: null, delivered_at: null }) }),
      ],
      total: 2,
    });
    const first = row().getByRole('button');
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(first).toHaveAccessibleName(`Weekend pods Email · ${shown(at(1))} · Opened 2 times · 1 click Clicked a link Sent`);
    expect(row('r2').getByRole('button')).toHaveAccessibleName(`Campaign with no name WhatsApp · ${shown(at(0))} · The number is not on WhatsApp Left out`);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(screen.getByRole('list', { name: 'Campaigns of this person' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 2');
    // What they did with one is only of interest once it is opened.
    expect(screen.queryByText('What they did with Weekend pods')).toBeNull();
    expect(screen.queryByTestId('campaign-load-more')).toBeNull();
  });

  it('opens one to everything about it, and closes it again', async () => {
    show();
    fireEvent.click(row().getByRole('button'));
    expect(row().getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    const details = within(row().getByRole('region', { name: /^Weekend pods/ }));
    expect(details.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual(['What happened', 'About this campaign']);
    expect(details.getByTestId('campaign-fact-address')).toHaveTextContent('asha@example.com');
    expect(details.getByText('What they did with Weekend pods')).toBeInTheDocument();
    expect(details.getByTestId('campaign-about-createdBy')).toHaveTextContent('Ravi Kumar');
    expect(details.queryByRole('alert')).toBeNull();
    fireEvent.click(row().getByRole('button'));
    await waitFor(() => expect(screen.queryByText('What they did with Weekend pods')).toBeNull());
  });

  it('opens one that was left out on the reason, and one no longer kept on that', () => {
    const renderStory = vi.fn(() => <p>What they did</p>);
    show({ renderStory, rows: [personCampaign({ campaign: null, recipient: recipient({ status: 'SKIPPED', reason_code: 'WEEKLY_CAP', sent_at: null }) })] });
    fireEvent.click(row().getByRole('button'));
    expect(row().getAllByRole('alert').map((one) => one.textContent)).toEqual([
      'Left out: Already had this week’s marketing messages.',
      'This campaign is no longer kept. Only this person’s part of it is.',
    ]);
    expect(row().queryByTestId('campaign-about')).toBeNull();
    // Somebody who was left out did nothing with it.
    expect(renderStory).not.toHaveBeenCalled();
  });

  it('loads more when there are more, and says when that fails', () => {
    const { props, unmount } = show({ hasMore: true, total: 41, moreError: 'No connection' });
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 41');
    expect(screen.getByRole('alert')).toHaveTextContent('No connection');
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(props.onLoadMore).toHaveBeenCalledTimes(1);
    unmount();
    show({ hasMore: true, loadingMore: true });
    expect(screen.getByTestId('campaign-load-more')).toBeDisabled();
  });

  it('holds its place while it loads', () => {
    show({ rows: [], total: 0, loading: true });
    expect(screen.getByRole('status', { name: 'Loading campaigns…' })).toBeInTheDocument();
    expect(screen.queryByTestId('campaign-list-empty')).toBeNull();
  });

  it('keeps what it has while it reads again', () => {
    show({ loading: true });
    expect(row().getByText('Weekend pods')).toBeInTheDocument();
  });

  it('says there are none, or none on the channel picked', () => {
    const { unmount } = show({ rows: [], total: 0 });
    expect(screen.getByRole('region', { name: 'No campaigns yet' })).toHaveTextContent('This person has not been part of a campaign.');
    unmount();
    show({ rows: [], total: 0, channel: 'STATUS' });
    expect(screen.getByRole('region', { name: 'No campaigns on this channel' })).toHaveTextContent('Pick another channel, or All.');
  });

  it('says why it could not be loaded, and tries again', () => {
    const { props, unmount } = show({ rows: [], total: 0, error: 'The server is not answering' });
    expect(screen.getByRole('alert')).toHaveTextContent('The server is not answering');
    expect(screen.queryByTestId('campaign-list-empty')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
    unmount();
    // What was loaded stays under it.
    show({ error: 'The server is not answering' });
    expect(screen.getByRole('alert')).toHaveTextContent('The server is not answering');
    expect(row().getByText('Weekend pods')).toBeInTheDocument();
  });

  it('is not drawn at all for somebody who may not see it', () => {
    show({ refused: true, rows: [], summary: null, error: 'Access Denied' });
    expect(screen.getByRole('region', { name: 'You cannot see this person’s campaigns' })).toHaveTextContent('Ask an admin if you need it.');
    expect(screen.queryByTestId('campaign-history')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Access Denied')).toBeNull();
  });
});
