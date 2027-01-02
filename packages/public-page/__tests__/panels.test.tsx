/** The link panel, the numbers and the phone's tracking row, by their props. */
import type { ComponentProps } from 'react';
import type { PublicPageInsights } from '@duncit/utils';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageTrackingRow } from '../src/PageTrackingRow';
import { PublicPageStatsPanel } from '../src/PublicPageStatsPanel';
import { PublishedLinkPanel } from '../src/PublishedLinkPanel';
import { insights, LINK, stubViewport } from './support/fixtures';

const linkProps = (over: Partial<ComponentProps<typeof PublishedLinkPanel>> = {}) => ({
  link: LINK,
  title: 'Blue Tokai',
  posterLoading: false,
  onCopy: vi.fn(),
  onDownloadQr: vi.fn(),
  onDownloadPoster: vi.fn(),
  ...over,
});

describe('the published link on a wide screen', () => {
  it('names the QR after the page and wires each action', () => {
    const props = linkProps({ tableLabelLoading: false, onDownloadTableLabel: vi.fn() });
    render(<PublishedLinkPanel {...props} />);

    expect(screen.getByRole('img', { name: 'QR code for Blue Tokai' })).toHaveAttribute('src', LINK.qr_data_url);
    expect(screen.getByRole('link', { name: 'Open page' })).toHaveAttribute('href', LINK.url);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download QR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download A4 poster' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download table label' }));

    expect(props.onCopy).toHaveBeenCalledTimes(1);
    expect(props.onDownloadQr).toHaveBeenCalledTimes(1);
    expect(props.onDownloadPoster).toHaveBeenCalledTimes(1);
    expect(props.onDownloadTableLabel).toHaveBeenCalledTimes(1);
  });

  it('says which file is being made', () => {
    render(<PublishedLinkPanel {...linkProps({ posterLoading: true, tableLabelLoading: true, onDownloadTableLabel: vi.fn() })} />);
    expect(screen.getByTestId('public-page-download-poster')).toHaveTextContent('Preparing poster…');
    expect(screen.getByTestId('public-page-download-table-label')).toHaveTextContent('Preparing table label…');
  });
});

describe('the published link on a phone', () => {
  it('has no Share where the browser cannot, and a row per download', () => {
    stubViewport(true);
    const props = linkProps({ extraRows: <span>more rows</span> });
    render(<PublishedLinkPanel {...props} />);

    expect(screen.queryByTestId('public-page-share-link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-page-download-table-label')).not.toBeInTheDocument();
    expect(screen.getByText('more rows')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('public-page-copy-link'));
    fireEvent.click(screen.getByTestId('public-page-download-qr'));
    fireEvent.click(screen.getByTestId('public-page-download-poster'));
    expect(props.onCopy).toHaveBeenCalledTimes(1);
    expect(props.onDownloadQr).toHaveBeenCalledTimes(1);
    expect(props.onDownloadPoster).toHaveBeenCalledTimes(1);
  });

  it('blocks a row while its file is made', () => {
    stubViewport(true);
    const props = linkProps({
      posterLoading: true,
      tableLabelLoading: true,
      onDownloadTableLabel: vi.fn(),
      onShare: vi.fn(),
    });
    render(<PublishedLinkPanel {...props} />);

    expect(screen.getByRole('button', { name: /Preparing poster…/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Preparing table label…/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(props.onShare).toHaveBeenCalledTimes(1);
  });

  it('offers the table label when there is nothing in the way', () => {
    stubViewport(true);
    const onDownloadTableLabel = vi.fn();
    render(<PublishedLinkPanel {...linkProps({ onDownloadTableLabel })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download table label' }));
    expect(onDownloadTableLabel).toHaveBeenCalledTimes(1);
  });
});

describe('the page numbers', () => {
  it('lists only the five biggest sources', () => {
    const platforms = ['a', 'b', 'c', 'd', 'e', 'f'].map((label, index) => ({ label, count: 10 - index }));
    render(
      <PublicPageStatsPanel
        insights={insights({ stats: { total_clicks: 45, unique_visitors: 30, platforms, cities: [] } })}
        days={30}
        onDaysChange={vi.fn()}
      />,
    );
    const sources = screen.getByTestId('public-page-sources');
    expect(within(sources).getAllByRole('listitem')).toHaveLength(5);
    expect(within(sources).queryByText('f')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-page-cities')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-stat-conversion')).toHaveTextContent('25%');
  });

  it('asks the owner to share the link when nobody has visited', () => {
    render(<PublicPageStatsPanel insights={insights({ stats: null, funnel: null })} days={30} onDaysChange={vi.fn()} />);
    expect(screen.getByTestId('public-page-stats-empty')).toHaveTextContent('No visits yet.');
    expect(screen.getByTestId('public-page-stat-clicks')).toHaveTextContent('0');
  });

  it('still draws an answer that carries totals but no breakdowns', () => {
    const partial = { ...insights(), stats: { total_clicks: 3, unique_visitors: 2 } } as unknown as PublicPageInsights;
    render(<PublicPageStatsPanel insights={partial} days={30} onDaysChange={vi.fn()} />);
    expect(screen.getByTestId('public-page-stat-clicks')).toHaveTextContent('3');
    expect(screen.queryByTestId('public-page-sources')).not.toBeInTheDocument();
  });

  it('opens on its own screen on a phone, with the periods as chips', async () => {
    stubViewport(true);
    const onDaysChange = vi.fn();
    render(<PageTrackingRow insights={insights()} days={30} onDaysChange={onDaysChange} />);
    fireEvent.click(screen.getByTestId('public-page-tracking'));

    expect(screen.getByRole('dialog')).toHaveAccessibleName();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByTestId('public-page-range-30')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('public-page-range-7')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByTestId('public-page-range-7'));
    expect(onDaysChange).toHaveBeenCalledWith(7);

    fireEvent.click(screen.getByTestId('public-page-tracking-close'));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the tracking screen on Escape', async () => {
    stubViewport(true);
    render(<PageTrackingRow insights={insights()} days={30} onDaysChange={vi.fn()} />);
    fireEvent.click(screen.getByTestId('public-page-tracking'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
