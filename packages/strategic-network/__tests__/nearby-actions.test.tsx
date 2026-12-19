import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TableQuerySnapshot } from '@duncit/table';
import { NearbyMapping } from '../src';
import {
  DELETE_NEARBY_SHORTLIST,
  FIND_NEARBY,
  MEASURE_NEARBY,
  NEARBY_CONTACT,
  NEARBY_EXPORT,
  NEARBY_MAP,
  NEARBY_MATCHES_TABLE,
  NEARBY_SHORTLISTS,
  READ_NEARBY_PDF,
  SAVE_NEARBY_SHORTLIST,
} from '../src/nearby/nearbyQueries';
import { answer, asked, client, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { contact, match, nearbyMap, pdf } from './nearby-fixtures';
import { clearTicks, fetchArgs, reloadRows, rows, seen } from './table-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('./table-mock')).tableMock }));
vi.mock('../src/map/NetworkMap', () => ({ default: () => null }));

const snapshot = { query: { page: 1, pageSize: 25, search: 'tap', sortBy: null, sortDir: 'asc', filters: [{ field: 'crm_status', op: 'in', values: ['Contacted'] }] }, total: 1 } as unknown as TableQuerySnapshot;

beforeEach(() => {
  resetApollo();
  for (const mock of [clearTicks, fetchArgs, reloadRows]) mock.mockReset();
  rows.current = [match()] as never;
  answer(NEARBY_MAP, { data: { strategicNearbyMap: nearbyMap() } });
  answer(NEARBY_MATCHES_TABLE, { data: { strategicNearbyMatchesTable: { rows: [match()] } } });
  answer(NEARBY_CONTACT, { data: { strategicNearbyContact: contact() } });
  answer(NEARBY_SHORTLISTS, { data: { strategicNearbyShortlists: [] } });
});

const open = (props: Partial<Parameters<typeof NearbyMapping>[0]> = {}) => renderWithProviders(<NearbyMapping tableId="test.nearby" anchorId="anchor-1" {...props} />);
const tick = (...ids: string[]) => act(() => seen.current?.selection?.onChange?.(ids.map((record_id) => match({ record_id })) as never));
const press = (testId: string) => userEvent.click(screen.getByTestId(testId));
const answerMutation = (document: Parameters<typeof mutationOf>[0], data: unknown) => mutationOf(document).mockResolvedValue({ data });

describe('a contact', () => {
  it("opens with the portal's own buttons, and never as a link that is not a web page", async () => {
    const actions = vi.fn(() => <p>Call from the lead</p>);
    open({ contactActions: actions });
    await press('nearby-contact-venue-1');
    expect(asked.get(NEARBY_CONTACT)).toMatchObject({ variables: { anchor_id: 'anchor-1', record_id: 'venue-1' }, fetchPolicy: 'no-cache' });
    expect(screen.getByText('Call from the lead')).toBeInTheDocument();
    expect(actions).toHaveBeenCalledWith(contact());
    expect(screen.getByText('owner@example.test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^https:\/\/taproom\.example\.com/ })).toBeInTheDocument();
    expect(screen.queryByText(en('strategic.contact.actionsHint'))).toBeNull();
    expect(document.body.innerHTML).not.toContain('ftp://');
    await userEvent.click(screen.getByRole('button', { name: en('strategic.close') }));
    await waitFor(() => expect(screen.queryByText('Call from the lead')).toBeNull());
  });

  it("says when none is known, and where to call from without the portal's buttons", async () => {
    answer(NEARBY_CONTACT, { data: { strategicNearbyContact: contact({ contacts: [] }) } });
    const view = open();
    await press('nearby-contact-venue-1');
    expect(screen.getByText(en('strategic.contact.empty'))).toBeInTheDocument();
    expect(screen.getByText(en('strategic.contact.actionsHint'))).toBeInTheDocument();
    view.unmount();
    answer(NEARBY_CONTACT, { loading: true });
    open();
    await press('nearby-row-venue-1');
    await press('nearby-selected-contact');
    expect(screen.getByText(en('strategic.contact.title'))).toBeInTheDocument();
  });
});

describe('routes', () => {
  it('are measured and the rows read again, and a missing one says why', async () => {
    open();
    await press('nearby-row-venue-1');
    answerMutation(MEASURE_NEARBY, { measureStrategicNearby: { notes: [] } });
    await press('nearby-selected-measure');
    expect(mutationOf(MEASURE_NEARBY)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', record_ids: ['venue-1'] } });
    expect(await screen.findByText(en('strategic.nearby.measured'))).toBeInTheDocument();
    expect(reloadRows).toHaveBeenCalledTimes(1);
    answerMutation(MEASURE_NEARBY, { measureStrategicNearby: { notes: ['No walking route.', 'Google Maps is busy.'] } });
    tick('venue-1', 'venue-2');
    await press('nearby-measure-ticked');
    expect(mutationOf(MEASURE_NEARBY)).toHaveBeenLastCalledWith({ variables: { anchor_id: 'anchor-1', record_ids: ['venue-1', 'venue-2'] } });
    expect(await screen.findByText('No walking route. Google Maps is busy.')).toBeInTheDocument();
  });

  it('stop at 25 at a time', () => {
    open();
    tick(...Array.from({ length: 26 }, (_one, index) => `venue-${index}`));
    expect(screen.getByTestId('nearby-measure-ticked')).toBeDisabled();
    expect(screen.getByText(en('strategic.nearby.measureMax', { vars: { max: 25 } }))).toBeInTheDocument();
    expect(screen.getByTestId('nearby-shortlist-ticked')).toBeEnabled();
  });
});

describe('a shortlist', () => {
  it('keeps the ticked matches, and the form stays when saving fails', async () => {
    open();
    tick('venue-1');
    await press('nearby-shortlist-ticked');
    fireEvent.change(screen.getByTestId('shortlist-name'), { target: { value: 'July' } });
    mutationOf(SAVE_NEARBY_SHORTLIST).mockRejectedValueOnce(new Error('That name is taken'));
    await press('shortlist-submit');
    expect(await screen.findByText('That name is taken')).toBeInTheDocument();
    expect(clearTicks).not.toHaveBeenCalled();
    await press('shortlist-submit');
    await waitFor(() => expect(screen.queryByTestId('shortlist-dialog')).toBeNull());
    expect(mutationOf(SAVE_NEARBY_SHORTLIST)).toHaveBeenLastCalledWith({ variables: { input: { name: 'July', note: '', anchor_id: 'anchor-1', record_ids: ['venue-1'] } } });
    expect(clearTicks).toHaveBeenCalledOnce();
  });

  it('can be left without saving', async () => {
    open();
    tick('venue-1');
    await press('nearby-shortlist-ticked');
    await userEvent.click(screen.getByRole('button', { name: en('strategic.cancel') }));
    await waitFor(() => expect(screen.queryByTestId('shortlist-dialog')).toBeNull());
    expect(mutationOf(SAVE_NEARBY_SHORTLIST)).not.toHaveBeenCalled();
  });

  it('is listed with who is on it, and deleted only after asking', async () => {
    const list = { id: 'list-1', name: 'July', note: 'Call first', created_by: 'Ravi', created_at: '2026-12-18T10:00:00.000Z', records: [{ id: 'creator-1', name: 'Meera Makes', entity_type: 'CREATOR' }] };
    answer(NEARBY_SHORTLISTS, { data: { strategicNearbyShortlists: [list] } });
    open();
    await press('nearby-shortlists');
    expect(screen.getByTestId('shortlist-list-1')).toHaveTextContent('Meera Makes (Creator)');
    const remove = en('strategic.shortlist.remove', { vars: { name: 'July' } });
    // The drawer is out of reach until the question has closed.
    const drop = async () => userEvent.click(await within(screen.getByTestId('shortlist-list-1')).findByRole('button', { name: remove }));
    const question = async () => (await screen.findByText(en('strategic.shortlist.removeBody'))).closest('[role="dialog"], [role="alertdialog"]') as HTMLElement;
    await drop();
    await userEvent.click(within(await question()).getByRole('button', { name: en('strategic.cancel') }));
    await waitFor(() => expect(screen.queryByText(en('strategic.shortlist.removeBody'))).toBeNull());
    expect(mutationOf(DELETE_NEARBY_SHORTLIST)).not.toHaveBeenCalled();
    await drop();
    await userEvent.click(within(await question()).getByRole('button', { name: remove }));
    await waitFor(() => expect(mutationOf(DELETE_NEARBY_SHORTLIST)).toHaveBeenCalledWith({ variables: { id: 'list-1' } }));
    await waitFor(() => expect(refetchOf(NEARBY_SHORTLISTS)).toHaveBeenCalledOnce());
  });

  it('says when there is none, and why they cannot be read', async () => {
    const view = open();
    await press('nearby-shortlists');
    expect(screen.getByText(en('strategic.shortlist.empty'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en('strategic.close') }));
    await waitFor(() => expect(screen.queryByText(en('strategic.shortlist.empty'))).toBeNull());
    view.unmount();
    answer(NEARBY_SHORTLISTS, { loading: true });
    const waiting = open();
    await press('nearby-shortlists');
    expect(screen.queryByText(en('strategic.shortlist.empty'))).toBeNull();
    waiting.unmount();
    answer(NEARBY_SHORTLISTS, { error: new Error('Offline') });
    open();
    await press('nearby-shortlists');
    expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Offline');
  });
});

describe('a row', () => {
  it('offers what can be done with it', async () => {
    const visit = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    open();
    const choose = async (key: string) => {
      await userEvent.click(screen.getByTestId('row-actions-menu'));
      await userEvent.click(await screen.findByTestId(`row-actions-menu-${key}`));
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    };
    await choose('crm');
    expect(visit).toHaveBeenCalledWith('https://crm.example.com/leads/9', '_blank', 'noopener,noreferrer');
    answerMutation(MEASURE_NEARBY, { measureStrategicNearby: { notes: [] } });
    await choose('measure');
    expect(mutationOf(MEASURE_NEARBY)).toHaveBeenCalledOnce();
    await choose('map');
    expect(screen.getByTestId('nearby-selected')).toBeInTheDocument();
    await choose('contact');
    expect(asked.has(NEARBY_CONTACT)).toBe(true);
    visit.mockRestore();
  });
});

describe('the export', () => {
  it("downloads with the table's own filters", async () => {
    const file = { base64: 'JVBERg==', filename: 'nearby.pdf', mime_type: 'application/pdf', count: 1, total: 1 };
    client.query.mockResolvedValue({ data: { strategicNearbyExport: file } });
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:nearby');
    globalThis.URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    open();
    act(() => seen.current?.onQueryChange(snapshot));
    await press('strategic-export');
    await userEvent.click(await screen.findByRole('menuitem', { name: en('strategic.actions.exportPdf') }));
    expect(client.query).toHaveBeenCalledWith({
      query: NEARBY_EXPORT,
      variables: { anchor_id: 'anchor-1', query: { search: 'tap', filters: [{ field: 'crm_status', op: 'in', value: null, values: ['Contacted'] }] }, format: 'PDF' },
      fetchPolicy: 'no-cache',
    });
    expect(await screen.findByText(en('strategic.actions.exported', { vars: { count: 1, total: 1 } }))).toBeInTheDocument();
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });
});

describe('a PDF', () => {
  const file = (name = 'list.pdf', type = 'application/pdf') => new File(['%PDF-1.4'], name, { type });
  const choose = (one: File) => fireEvent.change(screen.getByTestId('nearby-pdf-input'), { target: { files: [one] } });
  const start = async () => {
    open();
    await press('nearby-import');
  };

  it('shows who it names that Duncit already has, and keeps the ticked ones as a shortlist', async () => {
    await start();
    answerMutation(READ_NEARBY_PDF, { readStrategicNearbyPdf: pdf() });
    choose(file());
    const found = await screen.findByTestId('nearby-pdf-found');
    expect(mutationOf(READ_NEARBY_PDF)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', base64: btoa('%PDF-1.4') } });
    expect(found).toHaveTextContent('The Taproom (Venue): 1.4 km, already in this list');
    expect(found).toHaveTextContent('Meera Makes (Creator): 9 km, outside the radius');
    expect(found).toHaveTextContent('Not in Duncit (1)');
    expect(screen.queryByTestId('nearby-pdf-shortlist')).toBeNull();
    const box = screen.getByRole('checkbox', { name: 'Select Meera Makes' });
    await userEvent.click(box);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select The Taproom' }));
    await userEvent.click(box);
    await press('nearby-pdf-shortlist');
    fireEvent.change(screen.getByTestId('shortlist-name'), { target: { value: 'From the PDF' } });
    await press('shortlist-submit');
    await waitFor(() => expect(mutationOf(SAVE_NEARBY_SHORTLIST)).toHaveBeenCalledWith({ variables: { input: { name: 'From the PDF', note: '', anchor_id: 'anchor-1', record_ids: ['venue-1'] } } }));
    expect(mutationOf(FIND_NEARBY)).not.toHaveBeenCalled();
  });

  it('is refused before sending when it is not a PDF, and passes on what the server says', async () => {
    await start();
    choose(file('list.xlsx', 'application/vnd.ms-excel'));
    expect(screen.getByText(en('strategic.nearby.pdf.notPdf'))).toBeInTheDocument();
    expect(mutationOf(READ_NEARBY_PDF)).not.toHaveBeenCalled();
    mutationOf(READ_NEARBY_PDF).mockRejectedValueOnce(new Error('This PDF has no text'));
    choose(file());
    expect(await screen.findByText('This PDF has no text')).toBeInTheDocument();
    answerMutation(READ_NEARBY_PDF, { readStrategicNearbyPdf: pdf({ rows: [], unmatched: [], unmatched_total: 0 }) });
    choose(file());
    expect(await screen.findByText(en('strategic.nearby.pdf.noneFound'))).toBeInTheDocument();
    expect(screen.queryByText('This PDF has no text')).toBeNull();
  });

  it('comes from the file picker, and choosing none does nothing', async () => {
    await start();
    const picker = vi.spyOn(screen.getByTestId<HTMLInputElement>('nearby-pdf-input'), 'click').mockImplementation(() => undefined);
    await press('nearby-pdf-choose');
    expect(picker).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByTestId('nearby-pdf-input'), { target: { files: [] } });
    expect(mutationOf(READ_NEARBY_PDF)).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: en('strategic.close') }));
    await waitFor(() => expect(screen.queryByTestId('nearby-pdf')).toBeNull());
  });
});
