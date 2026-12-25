import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import BulkBar from '../../../../src/pages/uploads/BulkBar';
import StorageTotals from '../../../../src/pages/uploads/StorageTotals';
import UploadsFilters from '../../../../src/pages/uploads/UploadsFilters';
import { portalsAnswer, renderScreen, STAY_PENDING } from '../../helpers/render';

const withTotals = (rows: { portal: string; label: string | null; count: number; total_seconds: number | null; total_bytes: number | null }[]) => ({
  staffLearningPortals: rows.map((row) => ({ __typename: 'StaffLearningPortal', ...row })),
});

describe('the storage totals', () => {
  it('adds up videos, hours and size over every console', async () => {
    renderScreen(
      <StorageTotals />,
      {
        StaffLearningPortals: withTotals([
          { portal: 'crm', label: null, count: 4, total_seconds: 3600, total_bytes: 1024 ** 3 },
          { portal: 'finance', label: null, count: 6, total_seconds: 5400, total_bytes: 2 * 1024 ** 3 },
        ]),
      },
    );
    const region = await screen.findByRole('region', { name: 'Storage' });
    expect(within(region).getByTestId('storage-videos')).toHaveTextContent('10');
    expect(within(region).getByTestId('storage-hours')).toHaveTextContent('2.5');
    expect(within(region).getByTestId('storage-size')).toHaveTextContent('3');
  });

  it('counts a console with no recorded length or size as zero', async () => {
    renderScreen(<StorageTotals />, { StaffLearningPortals: withTotals([{ portal: 'crm', label: null, count: 2, total_seconds: null, total_bytes: null }]) });
    const region = await screen.findByRole('region', { name: 'Storage' });
    expect(within(region).getByTestId('storage-videos')).toHaveTextContent('2');
    expect(within(region).getByTestId('storage-size')).toHaveTextContent('Size not known');
    expect(screen.getByText('One per video (English and Hindi together), published and filed under a console. The table lists every recording, drafts included.')).toBeInTheDocument();
  });

  it('stacks into compact figures without icons on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));
    renderScreen(<StorageTotals />, { StaffLearningPortals: portalsAnswer([]) });

    const region = await screen.findByRole('region', { name: 'Storage' });

    expect(region.querySelectorAll('svg')).toHaveLength(0);
    expect(within(region).getByTestId('storage-videos').querySelector('h6')).not.toBeNull();
  });

  it('shows no figures while it loads', () => {
    renderScreen(<StorageTotals />, { StaffLearningPortals: STAY_PENDING });
    expect(screen.queryByRole('region', { name: 'Storage' })).not.toBeInTheDocument();
  });

  it('says the totals could not be loaded', async () => {
    renderScreen(<StorageTotals />, { StaffLearningPortals: new Error('down') });
    expect(await screen.findByText("We couldn't load the storage totals.")).toBeInTheDocument();
  });

  it('is happy with an empty list', async () => {
    renderScreen(<StorageTotals />, { StaffLearningPortals: portalsAnswer([]) });
    const region = await screen.findByRole('region', { name: 'Storage' });
    expect(within(region).getByTestId('storage-videos')).toHaveTextContent('0');
  });
});

describe('the two filters', () => {
  const mount = (portal: string | null = null, status: 'DRAFT' | 'PUBLISHED' | null = null) => {
    const handlers = { onPortal: vi.fn(), onStatus: vi.fn() };
    render(<UploadsFilters portal={portal} status={status} {...handlers} />);
    return handlers;
  };
  const choose = (label: string, option: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
    fireEvent.click(screen.getByRole('option', { name: option }));
  };

  it('starts on every console and every status', () => {
    mount();
    expect(screen.getByRole('combobox', { name: 'Console' })).toHaveTextContent('All consoles');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('All statuses');
  });

  it('shows the chosen console and status', () => {
    mount('finance', 'PUBLISHED');
    expect(screen.getByRole('combobox', { name: 'Console' })).toHaveTextContent('Finance');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Published');
  });

  it('hands over the console that was chosen, and null for all of them', () => {
    const handlers = mount('crm');
    choose('Console', 'Support');
    expect(handlers.onPortal).toHaveBeenCalledWith('support');
    choose('Console', 'All consoles');
    expect(handlers.onPortal).toHaveBeenLastCalledWith(null);
  });

  it('hands over the status that was chosen, and null for all of them', () => {
    const handlers = mount(null, 'DRAFT');
    choose('Status', 'Published');
    expect(handlers.onStatus).toHaveBeenCalledWith('PUBLISHED');
    choose('Status', 'All statuses');
    expect(handlers.onStatus).toHaveBeenLastCalledWith(null);
  });
});

describe('the bulk bar', () => {
  it('says how many are ticked and that the ticks cover this page only', () => {
    render(<BulkBar count={3} onChange={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('3 selected on this page');
    expect(screen.getByText('Ticks cover this page only.')).toBeInTheDocument();
  });

  it('publishes or unpublishes the ticked videos', () => {
    const onChange = vi.fn();
    render(<BulkBar count={2} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Publish selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish selected' }));
    expect(onChange.mock.calls).toEqual([['PUBLISHED'], ['DRAFT']]);
  });
});
