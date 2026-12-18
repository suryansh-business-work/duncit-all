import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../src/i18n';
import { REFRESH_STRATEGIC_ROUTE, STRATEGIC_EXPORT, STRATEGIC_SCORE_EVIDENCE } from '../src/queries';
import ExportMenu from '../src/results/ExportMenu';
import { resultColumns } from '../src/results/resultColumns';
import SelectedCard from '../src/results/SelectedCard';
import type { Result } from '../src/types';
import { result, scores, venue } from './fixtures';
import { answer, client, mutationOf, refetchOf, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);
const download = vi.hoisted(() => vi.fn());
vi.mock('@duncit/utils', async (load) => ({ ...(await load<object>()), downloadBase64File: download }));

beforeEach(() => {
  resetApollo();
  download.mockReset();
});

describe('resultColumns', () => {
  const handlers = { onSelect: vi.fn(), onContact: vi.fn(), onScores: vi.fn(), menu: () => [{ key: 'map', label: 'Show on map', onClick: vi.fn() }] };
  const columns = resultColumns(fallbackT, handlers);
  const column = (field: string) => columns.find((one) => one.field === field);
  const text = (field: string, row: Result) => column(field)?.valueGetter?.(row);
  const cell = (field: string, row: Result) => render(<>{column(field)?.cellRenderer?.(row)}</>);

  it('reads a row in words', () => {
    const row = result();
    expect(text('name', row)).toBe('Clay Cafe');
    expect(text('entity_type', row)).toBe(en('strategic.types.VENUE'));
    expect(text('category', row)).toBe('Workshops');
    expect(text('distance_km', row)).toBe('1.4 km');
    expect(text('driving_minutes', row)).toBe('1.9 km, 7 min');
    expect(text('city', row)).toBe('Gomti Nagar, Lucknow');
    expect(text('past_events', row)).toBe(4);
    expect(text('pricing', row)).toContain('450');
    expect(text('capacity', row)).toBe(en('strategic.units.peopleRange', { vars: { min: 10, max: 40 } }));
    expect(text('crm_status', row)).toBe(en('strategic.crmStatuses.NEW'));
    expect(text('onboarding_status', row)).toBe(en('strategic.onboardingStatuses.NOT_ONBOARDED'));
    expect(text('quality_score', row)).toBe(64);
    expect(text('compatibility_score', row)).toBe(72);
    expect(text('evidence_count', row)).toBe(5);
  });

  it('says not known for a price nobody stated, and counts members for a community', () => {
    const pricing = { ticket_price: null, per_person_price: null, session_cost: null, hourly_charge: null, minimum_spend: null, budget_max: null };
    const row = result({ pricing, member_count: 320, compatibility: null });
    expect(text('pricing', row)).toBe(en('strategic.notKnown'));
    expect(text('capacity', row)).toBe(en('strategic.results.members', { vars: { count: 320 } }));
    expect(text('compatibility_score', row)).toBeUndefined();
  });

  it('offers only the sorts and filters the server allows', () => {
    const allowed = (key: 'sortable' | 'filterable') => columns.filter((one) => one[key] !== false && one.type !== 'actions').map((one) => one.field);
    expect(allowed('sortable')).toEqual(['name', 'entity_type', 'category', 'distance_km', 'driving_minutes', 'city', 'quality_score', 'compatibility_score', 'crm_status']);
    expect(allowed('filterable')).toEqual(['entity_type', 'category', 'distance_km', 'driving_minutes', 'city', 'quality_score', 'compatibility_score', 'crm_status', 'onboarding_status']);
  });

  it('links the CRM status to the lead once there is one', () => {
    const { unmount } = cell('crm_status', result());
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://crm.example.com/leads/1');
    unmount();
    cell('crm_status', result({ entity: venue({ crm_url: null }) }));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(en('strategic.crmStatuses.NEW'))).toBeInTheDocument();
  });

  it('opens the partner, its contacts and its scores from their own cells', async () => {
    cell('name', result());
    cell('contact', result());
    cell('evidence_count', result());
    await userEvent.click(screen.getByTestId('strategic-row-venue-1'));
    await userEvent.click(screen.getByTestId('strategic-contact-venue-1'));
    await userEvent.click(screen.getByRole('button', { name: `${en('strategic.results.scores')}: Clay Cafe` }));
    expect(handlers.onSelect).toHaveBeenCalledWith('venue-1');
    expect(handlers.onContact).toHaveBeenCalledWith('venue-1');
    expect(handlers.onScores).toHaveBeenCalledWith('venue-1');
  });

  it('draws the chips and names the row menu after the partner', () => {
    for (const field of ['entity_type', 'quality_score', 'compatibility_score', 'onboarding_status', 'menu']) cell(field, result({ compatibility: null }));
    expect(screen.getByText(en('strategic.types.VENUE'))).toBeInTheDocument();
    expect(screen.getByText('64')).toBeInTheDocument();
    expect(screen.getByText(en('strategic.anchor.notScored'))).toBeInTheDocument();
    expect(screen.getByText(en('strategic.onboardingStatuses.NOT_ONBOARDED'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en('strategic.results.menuFor', { vars: { name: 'Clay Cafe' } }) })).toBeInTheDocument();
  });
});

describe('ExportMenu', () => {
  const variables = { anchor_id: 'anchor-1', job_id: null, query: { search: 'cafe' } };
  const choose = async (key: string) => {
    await userEvent.click(screen.getByTestId('strategic-export'));
    await userEvent.click(await screen.findByRole('menuitem', { name: en(key) }));
  };

  it.each([
    ['strategic.actions.exportPdf', 'PDF'],
    ['strategic.actions.exportXlsx', 'XLSX'],
  ])('downloads the matches the table shows (%s)', async (key, format) => {
    client.query.mockResolvedValue({ data: { strategicExport: { filename: `network.${format}`, mime_type: 'application/test', base64: 'QQ==', count: 3, total: 3 } } });
    renderWithProviders(<ExportMenu variables={variables} />);
    await choose(key);
    expect(await screen.findByText(en('strategic.actions.exported', { vars: { count: 3, total: 3 } }))).toBeInTheDocument();
    expect(client.query).toHaveBeenCalledWith({ query: STRATEGIC_EXPORT, variables: { ...variables, format }, fetchPolicy: 'no-cache' });
    expect(download).toHaveBeenCalledWith('QQ==', `network.${format}`, 'application/test');
  });

  it('says why a report could not be made, and can be pressed again', async () => {
    client.query.mockRejectedValue(new Error('Too many partners'));
    renderWithProviders(<ExportMenu variables={variables} />);
    await choose('strategic.actions.exportPdf');
    expect(await screen.findByText('Too many partners')).toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('strategic-export')).toBeEnabled());
  });

  it('closes on Escape without making anything', async () => {
    renderWithProviders(<ExportMenu variables={variables} />);
    await userEvent.click(screen.getByTestId('strategic-export'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(client.query).not.toHaveBeenCalled();
  });
});

describe('SelectedCard', () => {
  const open = (props: Partial<Parameters<typeof SelectedCard>[0]> = {}) => {
    const handlers = { onContact: vi.fn(), onScores: vi.fn(), onClear: vi.fn() };
    const view = renderWithProviders(<SelectedCard anchorId="anchor-1" targetId="venue-1" {...handlers} {...props} />);
    return { ...handlers, ...view };
  };
  const value = (key: string) => screen.getAllByRole('definition')[screen.getAllByRole('term').findIndex((term) => term.textContent === en(key))];

  it('keeps the straight line and each route apart', () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores() } });
    open();
    expect(value('strategic.selected.straight')).toHaveTextContent('1.4 km');
    expect(value('strategic.selected.driving')).toHaveTextContent('1.9 km, 7 min');
    expect(value('strategic.selected.walking')).toHaveTextContent(en('strategic.selected.noRoute'));
    expect(value('strategic.contact.address')).toHaveTextContent('12 Test Road');
    expect(screen.getByText(en('strategic.selected.sharedInterests', { vars: { topics: 'pottery, art' } }))).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-selected-anchor')).toBeNull();
  });

  it.each([
    [{ address: '' }, 'Gomti Nagar, Lucknow'],
    [{ address: '', area: '', city: '' }, en('strategic.notKnown')],
  ])('gives the closest address there is', (over, shown) => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores({ target: venue(over), matching_topics: [], forward: null }) } });
    open();
    expect(value('strategic.contact.address')).toHaveTextContent(shown);
    expect(screen.getByText(`${en('strategic.anchor.compatibility')}: ${en('strategic.anchor.notScored')}`)).toBeInTheDocument();
  });

  it('leads to the contacts, the scores and a new centre, and can be put away', async () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores() } });
    const onAnchor = vi.fn();
    const { onContact, onScores, onClear } = open({ onAnchor });
    await userEvent.click(screen.getByTestId('strategic-selected-contact'));
    await userEvent.click(screen.getByTestId('strategic-selected-scores'));
    await userEvent.click(screen.getByTestId('strategic-selected-anchor'));
    await userEvent.click(screen.getByRole('button', { name: en('strategic.selected.clear') }));
    for (const handler of [onContact, onScores, onAnchor]) expect(handler).toHaveBeenCalledWith('venue-1');
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('measures the route and reads it back', async () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores({ driving: null }) } });
    mutationOf(REFRESH_STRATEGIC_ROUTE).mockResolvedValue({ data: { refreshStrategicRoute: { driving: { distance_km: 1.9, minutes: 7 }, notes: [] } } });
    open();
    await userEvent.click(screen.getByTestId('strategic-selected-route'));
    await waitFor(() => expect(refetchOf(STRATEGIC_SCORE_EVIDENCE)).toHaveBeenCalledOnce());
    expect(mutationOf(REFRESH_STRATEGIC_ROUTE)).toHaveBeenCalledWith({ variables: { anchor_id: 'anchor-1', target_id: 'venue-1' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    [['No road there'], 'No road there'],
    [[], en('strategic.notKnown')],
  ])('says why there is no route instead of inventing one', async (notes, reason) => {
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores({ driving: null }) } });
    mutationOf(REFRESH_STRATEGIC_ROUTE).mockResolvedValue({ data: { refreshStrategicRoute: { driving: null, notes } } });
    open();
    await userEvent.click(screen.getByTestId('strategic-selected-route'));
    expect(await screen.findByText(en('strategic.selected.routeFailed', { vars: { reason } }))).toBeInTheDocument();
  });

  it('holds its place while the pair is read', () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { loading: true });
    open();
    expect(screen.getByTestId('strategic-selected')).toBeInTheDocument();
    expect(screen.queryByTestId('strategic-selected-contact')).toBeNull();
  });

  it('shows why the pair could not be read, and keeps a pair it already has', () => {
    answer(STRATEGIC_SCORE_EVIDENCE, { error: new Error('Not in your city') });
    const { unmount } = open();
    expect(within(screen.getByTestId('strategic-selected')).getByText(/Not in your city/)).toBeInTheDocument();
    unmount();
    answer(STRATEGIC_SCORE_EVIDENCE, { data: { strategicScoreEvidence: scores() }, loading: true, error: new Error('Not in your city') });
    open();
    expect(screen.getByText('Clay Cafe')).toBeInTheDocument();
    expect(screen.queryByText(/Not in your city/)).toBeNull();
  });
});
