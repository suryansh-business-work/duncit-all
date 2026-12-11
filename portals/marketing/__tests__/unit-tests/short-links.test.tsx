import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import {
  campaignsForShortLinkMock,
  createShortLinkMock,
  deleteShortLinkMock,
  makeShortLinkRow,
  shortLinkCodeCheckMock,
  shortLinkOptionsMock,
} from '../mocks';
import { DuncitTable, __setTableRows, fetchRowsFrom } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({
    formatDateTime: (d: Date | string) => `fmt:${String(d)}`,
    formatDate: (d: Date | string) => `day:${String(d)}`,
  }),
}));
const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
}));
const clipboardMock = vi.hoisted(() => ({ copyToClipboard: vi.fn() }));
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  copyToClipboard: clipboardMock.copyToClipboard,
}));

import ShortLinksPage from '../../src/pages/short-links-page/ShortLinksPage';
import CopyableUrl from '../../src/pages/short-links-page/CopyableUrl';
import CreateShortLinkDialog from '../../src/pages/short-links-page/CreateShortLinkDialog';
import { getShortLinkColumns } from '../../src/pages/short-links-page/columns';
import type {
  CampaignChoice,
  ShortLinkOption,
  ShortLinkRow,
} from '../../src/pages/short-links-page/queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const SOURCES: ShortLinkOption[] = [
  { value: 'INSTAGRAM', label: 'Instagram', utm_value: 'instagram', requires_text: false },
  { value: 'OTHER', label: 'Other', utm_value: '', requires_text: true },
];
const MEDIUMS: ShortLinkOption[] = [
  { value: 'SOCIAL', label: 'Social', utm_value: 'social', requires_text: false },
  { value: 'OTHER', label: 'Other', utm_value: '', requires_text: true },
];
const CAMPAIGNS: CampaignChoice[] = [
  { campaign_id: 'camp-1', name: 'Badminton Launch', utm_campaign: 'badminton_launch', kind: 'EMAIL' },
];

const pageMocks = () => [shortLinkOptionsMock(), campaignsForShortLinkMock()];

/** The list page behind its route, with the detail route stubbed so opening a
 * link lands somewhere observable. */
const renderPage = (mocks = pageMocks()) =>
  renderWithProviders(<ShortLinksPage />, {
    mocks,
    initialEntries: ['/short-links'],
    routes: (
      <>
        <Route path="/short-links" element={<ShortLinksPage />} />
        <Route path="/short-links/:linkId" element={<div>link-detail</div>} />
      </>
    ),
  });

beforeEach(() => {
  __setTableRows([]);
  clipboardMock.copyToClipboard.mockResolvedValue(true);
});
afterEach(() => {
  vi.clearAllMocks();
});

/** The columns rendered through the shared table mock. */
function ShortLinksTableHarness({
  rows,
  onView = vi.fn(),
  onDelete = vi.fn(),
}: Readonly<{
  rows: ShortLinkRow[];
  onView?: (row: ShortLinkRow) => void;
  onDelete?: (row: ShortLinkRow) => void;
}>) {
  return (
    <DuncitTable
      columns={getShortLinkColumns(
        { sources: SOURCES, mediums: MEDIUMS, campaigns: CAMPAIGNS, onView, onDelete },
        t,
      )}
      fetchRows={fetchRowsFrom(rows)}
      getRowId={(row: ShortLinkRow) => row.id}
    />
  );
}

// ===========================================================================
describe('short link columns', () => {
  const cols = () =>
    getShortLinkColumns(
      {
        sources: SOURCES,
        mediums: MEDIUMS,
        campaigns: CAMPAIGNS,
        onView: vi.fn(),
        onDelete: vi.fn(),
      },
      t,
    );
  const value = (field: string, row: ShortLinkRow) =>
    cols().find((column) => column.field === field)?.valueGetter?.(row);

  it('reads the sortable value off each column', () => {
    const row = makeShortLinkRow({ utm_campaign: 'spring_sale' });
    expect(value('label', row)).toBe('Diwali pod push');
    expect(value('source', row)).toBe('Instagram');
    expect(value('medium', row)).toBe('Social');
    expect(value('utm_campaign', row)).toBe('spring_sale');
    expect(value('is_active', row)).toBe('Active');
    expect(value('is_active', makeShortLinkRow({ is_active: false }))).toBe('Retired');
  });

  // The slug is what is stored, but nobody filters a report by it.
  it('names a known campaign instead of showing its slug', () => {
    expect(value('utm_campaign', makeShortLinkRow({ utm_campaign: 'badminton_launch' }))).toBe(
      'Badminton Launch',
    );
  });

  // "Other" on its own tells a marketer nothing — the free text is the answer.
  it('shows the free text a link was made for, not the word Other', () => {
    const row = makeShortLinkRow({
      source: 'OTHER',
      source_other: 'Campus Ambassador',
      medium: 'OTHER',
      medium_other: 'Print Flyer',
    });
    expect(value('source', row)).toBe('Campus Ambassador');
    expect(value('medium', row)).toBe('Print Flyer');
  });

  it('falls back to the stored value when an option is unknown, and em-dashes no campaign', () => {
    const row = makeShortLinkRow({ source: 'RETIRED_CHANNEL', medium: 'OTHER', medium_other: null });
    expect(value('source', row)).toBe('RETIRED_CHANNEL');
    expect(value('source', makeShortLinkRow({ source: 'OTHER', source_other: null }))).toBe('Other');
    expect(value('medium', row)).toBe('Other');
    expect(value('utm_campaign', row)).toBe('—');
  });

  it('renders the label with its code and the retired state', async () => {
    renderWithProviders(<ShortLinksTableHarness rows={[makeShortLinkRow({ is_active: false })]} />);
    const row = await screen.findByTestId('table-row');
    expect(row).toHaveTextContent('Diwali pod push');
    expect(row).toHaveTextContent('/aB3xY9Zq');
    expect(row).toHaveTextContent('Retired');
  });

  it('shows a live link as Active', async () => {
    renderWithProviders(<ShortLinksTableHarness rows={[makeShortLinkRow()]} />);
    expect(await screen.findByTestId('cell-is_active')).toHaveTextContent('ActiveActive');
  });

  it('leaves out where a link lands unless asked to show it', () => {
    expect(cols().map((column) => column.field)).not.toContain('destination_url');
  });

  // On External Links the destination is the whole point — shown by its host.
  describe('with the destination shown', () => {
    const externalCols = () =>
      getShortLinkColumns(
        {
          sources: SOURCES,
          mediums: MEDIUMS,
          campaigns: CAMPAIGNS,
          showDestination: true,
          onView: vi.fn(),
          onDelete: vi.fn(),
        },
        t,
      );
    const destination = () => externalCols().find((column) => column.field === 'destination_url');

    it('adds a Where it lands column straight after the link', () => {
      const fields = externalCols().map((column) => column.field);
      expect(fields.indexOf('destination_url')).toBe(fields.indexOf('label') + 1);
      expect(destination()?.headerName).toBe('Where it lands');
    });

    it('reads the host of the destination, without its www', () => {
      const row = makeShortLinkRow({ destination_url: 'https://www.partner.example.com/offer?x=1' });
      expect(destination()?.valueGetter?.(row)).toBe('partner.example.com');
    });

    it('keeps a destination that will not parse as it was stored', () => {
      const row = makeShortLinkRow({ destination_url: 'not a url' });
      expect(destination()?.valueGetter?.(row)).toBe('not a url');
    });

    it('renders the host in the cell', async () => {
      renderWithProviders(
        <DuncitTable
          columns={externalCols()}
          fetchRows={fetchRowsFrom([
            makeShortLinkRow({ destination_url: 'https://www.partner.example.com/offer' }),
          ])}
          getRowId={(row: ShortLinkRow) => row.id}
        />,
      );
      const cell = await screen.findByTestId('cell-destination_url');
      expect(cell).toHaveTextContent('partner.example.compartner.example.com');
      expect(cell).not.toHaveTextContent('/offer');
      // The full address is one hover away.
      expect(within(cell).getByLabelText('https://www.partner.example.com/offer')).toHaveTextContent(
        'partner.example.com',
      );
    });
  });

  it('opens and deletes a row from its actions', async () => {
    const onView = vi.fn();
    const onDelete = vi.fn();
    renderWithProviders(
      <ShortLinksTableHarness rows={[makeShortLinkRow()]} onView={onView} onDelete={onDelete} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open link details' }));
    expect(onView).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete link' }));
    expect(onDelete).toHaveBeenCalled();
  });
});

// ===========================================================================
describe('CreateShortLinkDialog', () => {
  const renderDialog = (external?: boolean) =>
    renderWithProviders(
      <CreateShortLinkDialog
        options={{ sources: SOURCES, mediums: MEDIUMS }}
        external={external}
        onClose={vi.fn()}
        onCreated={vi.fn()}
      />,
      { mocks: pageMocks() },
    );

  it('introduces a duncit.com short link by default', () => {
    renderDialog();
    expect(screen.getByText('New short link')).toBeInTheDocument();
    expect(screen.getByText(/tags its destination for you/)).toBeInTheDocument();
    expect(screen.queryByText('New external link')).not.toBeInTheDocument();
  });

  // A link to somebody else's page is a different rule, so it reads differently.
  it('introduces an external link as a link to somebody else’s page', () => {
    renderDialog(true);
    expect(screen.getByText('New external link')).toBeInTheDocument();
    expect(screen.getByText(/link to somebody else’s page/)).toBeInTheDocument();
    expect(screen.queryByText('New short link')).not.toBeInTheDocument();
  });
});

// ===========================================================================
describe('CopyableUrl', () => {
  it('copies the link and says so', async () => {
    renderWithProviders(<CopyableUrl url="https://duncit.com/aB3xY9Zq" label="Share this" />);
    expect(screen.getByText('Share this')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(clipboardMock.copyToClipboard).toHaveBeenCalledWith('https://duncit.com/aB3xY9Zq');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  // Claiming "Copied" for a copy that never happened is worse than saying so.
  it('admits when the clipboard refused', async () => {
    clipboardMock.copyToClipboard.mockResolvedValue(false);
    renderWithProviders(<CopyableUrl url="https://duncit.com/aB3xY9Zq" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('button', { name: /Could not copy/ })).toBeInTheDocument();
  });

  it('admits when the clipboard call throws outright', async () => {
    clipboardMock.copyToClipboard.mockRejectedValue(new Error('blocked'));
    renderWithProviders(<CopyableUrl url="https://duncit.com/aB3xY9Zq" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('button', { name: /Could not copy/ })).toBeInTheDocument();
  });
});

// ===========================================================================
describe('ShortLinksPage', () => {
  it('says so when there are no links yet', async () => {
    renderPage();
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('No short links yet');
  });

  it('creates a link and goes straight to its detail page', async () => {
    renderPage([...pageMocks(), createShortLinkMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));

    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: 'Diwali pod push' } });
    fireEvent.change(screen.getByLabelText(/^Destination/), {
      target: { value: 'https://mweb.duncit.com/club/c1/pod/p1' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Link creating for/));
    fireEvent.click(await screen.findByRole('option', { name: 'Instagram' }));
    fireEvent.mouseDown(screen.getByLabelText(/^Medium/));
    fireEvent.click(await screen.findByRole('option', { name: 'Social' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Create link' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));

    expect(await screen.findByText('link-detail')).toBeInTheDocument();
  });

  it('creates a link under a path of its own, and shows the server refusing a path taken meanwhile', async () => {
    const sent: unknown[] = [];
    const created = createShortLinkMock({ code: 'diwali-sale' });
    renderPage([
      ...pageMocks(),
      shortLinkCodeCheckMock('diwali-sale'),
      createShortLinkMock({}, { failWith: 'This link path is already used by another link' }),
      {
        ...created,
        request: {
          ...created.request,
          variables: (v: { input: unknown }) => {
            sent.push(v.input);
            return true;
          },
        },
      },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));
    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: 'Diwali pod push' } });
    fireEvent.change(screen.getByLabelText(/^Destination/), {
      target: { value: 'https://mweb.duncit.com/club/c1/pod/p1' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Link creating for/));
    fireEvent.click(await screen.findByRole('option', { name: 'Instagram' }));
    fireEvent.mouseDown(screen.getByLabelText(/^Medium/));
    fireEvent.click(await screen.findByRole('option', { name: 'Social' }));
    fireEvent.change(screen.getByLabelText(/^Custom link path/), { target: { value: 'diwali-sale' } });
    expect(await screen.findByText('Available: https://duncit.com/diwali-sale', {}, { timeout: 3000 })).toBeInTheDocument();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Create link' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    expect(await screen.findByText('This link path is already used by another link')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));
    expect(await screen.findByText('link-detail')).toBeInTheDocument();
    expect(sent.length).toBeGreaterThan(0);
    expect(sent).toEqual(sent.map(() => expect.objectContaining({ code: 'diwali-sale' })));
  });

  it('asks what Other means before it will create the link', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));

    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: 'Poster run' } });
    fireEvent.change(screen.getByLabelText(/^Destination/), {
      target: { value: 'https://mweb.duncit.com/shop' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Link creating for/));
    fireEvent.click(await screen.findByRole('option', { name: 'Other' }));

    expect(await screen.findByLabelText(/Which channel/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create link' })).toBeDisabled());
  });

  it('asks what an Other medium means too', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));
    fireEvent.mouseDown(screen.getByLabelText(/^Medium/));
    fireEvent.click(await screen.findByRole('option', { name: 'Other' }));
    expect(await screen.findByLabelText(/Which medium/)).toBeInTheDocument();
  });

  it('surfaces a refused destination instead of failing silently', async () => {
    renderPage([
      ...pageMocks(),
      createShortLinkMock({}, { failWith: 'A duncit.com short link may only point at a Duncit site' }),
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));
    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: 'Diwali pod push' } });
    fireEvent.change(screen.getByLabelText(/^Destination/), {
      target: { value: 'https://mweb.duncit.com/shop' },
    });
    fireEvent.mouseDown(screen.getByLabelText(/Link creating for/));
    fireEvent.click(await screen.findByRole('option', { name: 'Instagram' }));
    fireEvent.mouseDown(screen.getByLabelText(/^Medium/));
    fireEvent.click(await screen.findByRole('option', { name: 'Social' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create link' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Create link' }));

    expect(await screen.findByText(/may only point at a Duncit site/)).toBeInTheDocument();
  });

  it('backs out of creating without making anything', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New short link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByLabelText(/^Destination/)).not.toBeInTheDocument());
  });

  it('opens a link from a row click', async () => {
    __setTableRows([makeShortLinkRow()]);
    renderPage();
    fireEvent.click(await screen.findByText('rowclick-0'));
    expect(await screen.findByText('link-detail')).toBeInTheDocument();
  });

  // Deleting breaks anything already printed — the confirm has to say so.
  it('deletes a link after confirming, and warns what that costs', async () => {
    __setTableRows([makeShortLinkRow()]);
    renderPage([...pageMocks(), deleteShortLinkMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete link' }));

    expect(await screen.findByText('Delete this short link?')).toBeInTheDocument();
    expect(screen.getByText(/already printed or posted will 404/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('“Diwali pod push” deleted'),
    );
  });

  it('surfaces a failed delete instead of closing silently', async () => {
    __setTableRows([makeShortLinkRow()]);
    renderPage([...pageMocks(), deleteShortLinkMock({ failWith: 'still referenced' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/still referenced/)).toBeInTheDocument();
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('lets you back out of the delete confirm', async () => {
    __setTableRows([makeShortLinkRow()]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByText('Delete this short link?')).not.toBeInTheDocument(),
    );
  });
});
