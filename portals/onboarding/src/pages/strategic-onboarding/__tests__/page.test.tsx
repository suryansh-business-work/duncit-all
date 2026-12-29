/** Strategic Onboarding: the partner tables, the open partner's nearby list and the automatic update. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { Route, Routes, useLocation } from 'react-router';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import type { NearbyOptions } from '@duncit/strategic-network';
import { show, t } from '../../external-lead-discovery/__tests__/kit';
import { fetchArgs, rows } from '../../external-lead-discovery/__tests__/table-mock';
import { NEARBY_ANCHORS_TABLE, NEARBY_SETTINGS, UPDATE_NEARBY_SETTINGS, type NearbyAnchorRow } from '../queries';

vi.mock('@duncit/table', async (load) => ({ ...(await load<object>()), ...(await import('../../external-lead-discovery/__tests__/table-mock')).tableMock }));
vi.mock('@duncit/strategic-network', async (load) => ({
  ...(await load<object>()),
  // The mapping has its own tests; here only what this page hands it matters.
  NearbyMapping: ({ anchorId, tableId, toolbar }: Readonly<NearbyOptions & { anchorId: string }>) => (
    <div data-testid="mapping" data-anchor={anchorId} data-table={tableId}>
      {toolbar}
    </div>
  ),
}));

const { default: StrategicOnboardingPage } = await import('../StrategicOnboardingPage');

/** Made-up partner: no real person or business. */
const row = ({ record, ...over }: Partial<Omit<NearbyAnchorRow, 'record'>> & { record?: Partial<NearbyAnchorRow['record']> } = {}): NearbyAnchorRow => ({
  record: {
    id: 'host-1',
    name: 'Asha Pottery',
    category: 'Workshops',
    city: 'Mumbai',
    area: 'Andheri West',
    onboarding_status: 'ONBOARDED',
    partner_url: 'https://onboarding.example.com/hosts/1',
    crm_url: null,
    ...record,
  },
  status: 'READY',
  centre_label: 'Clay Cafe',
  centre_source: 'EVENT_VENUE',
  radius_km: 7.5,
  total: 12,
  level: 9,
  users: 140,
  refreshed_at: '2026-12-18T10:00:00.000Z',
  ...over,
});

const Address = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
};
const open = (at: string, mocks: MockedResponse[] = []) =>
  show(
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Routes>
        <Route path="/strategic-onboarding" element={<StrategicOnboardingPage />} />
        <Route path="/strategic-onboarding/:tab" element={<StrategicOnboardingPage />} />
      </Routes>
      <Address />
    </LocalizationProvider>,
    mocks,
    at
  );
const address = () => screen.getByTestId('address').textContent;
const cell = (field: string) => within(screen.getByTestId('row-host-1')).getByTestId(`cell-${field}`);

beforeEach(() => {
  vi.clearAllMocks();
  rows.current = [row()] as never;
});

describe('the partner tables', () => {
  it('open on Hosts, and follow the tab in the address bar', () => {
    open('/strategic-onboarding');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Hosts', 'Venues', 'Communities']);
    expect(fetchArgs).toHaveBeenLastCalledWith(expect.anything(), NEARBY_ANCHORS_TABLE, 'strategicNearbyAnchorsTable', { extraVariables: { type: 'HOST' } }, ['HOST']);
    fireEvent.click(screen.getByRole('tab', { name: 'Venues' }));
    expect(address()).toBe('/strategic-onboarding/venues');
    expect(fetchArgs).toHaveBeenLastCalledWith(expect.anything(), NEARBY_ANCHORS_TABLE, 'strategicNearbyAnchorsTable', { extraVariables: { type: 'VENUE' } }, ['VENUE']);
    expect(screen.getByRole('textbox', { name: t('strategic.anchors.searchVenue') })).toBeInTheDocument();
  });

  it('explain the twelve shades above the tables, and leave them out of one partner’s list', () => {
    open('/strategic-onboarding');
    expect(screen.getByTestId('nearby-scale')).toHaveTextContent(t('strategic.nearby.readiness.rule'));
    fireEvent.click(screen.getByTestId('nearby-anchor-host-1'));
    expect(screen.queryByTestId('nearby-scale')).toBeNull();
  });

  it('offer no AI research: that is External Lead Discovery', () => {
    open('/strategic-onboarding');
    expect(screen.queryByTestId('strategic-open-weights')).toBeNull();
    expect(screen.queryByTestId('strategic-open-schedules')).toBeNull();
    expect(screen.queryByText(t('strategic.anchors.start'))).toBeNull();
  });

  it('go home from a tab that does not exist', () => {
    open('/strategic-onboarding/brands');
    expect(address()).toBe('/strategic-onboarding');
  });

  it('show how the list of each stands', () => {
    open('/strategic-onboarding');
    const shown = (field: string) => cell(field).dataset.value;
    expect(['name', 'city', 'area', 'category'].map(shown)).toEqual(['Asha Pottery', 'Mumbai', 'Andheri West', 'Workshops']);
    expect(shown('centre_label')).toBe('Clay Cafe');
    expect(shown('radius_km')).toBe('7.5 km');
    expect([shown('level'), shown('users')]).toEqual(['9', '140']);
    expect(cell('level')).toHaveTextContent(`${t('strategic.nearby.readiness.level', { vars: { level: 9, levels: 12 } })}, ${t('strategic.nearby.readiness.bands.HIGH')}`);
    expect(shown('refreshed_at')).toContain('2026');
    expect(cell('onboarding_status')).toHaveTextContent('Onboarded');
    expect(cell('status')).toHaveTextContent('Ready');
  });

  it('say what a private address is, and that a place must be verified', () => {
    rows.current = [row({ centre_label: '', centre_source: 'REGISTERED_ADDRESS', status: 'UNRESOLVED' })] as never;
    open('/strategic-onboarding');
    expect(cell('centre_label')).toHaveAttribute('data-value', 'Registered address');
    expect(cell('status')).toHaveTextContent('Location verification required');
  });

  it('leave out what a partner without a list does not have', () => {
    rows.current = [row({ centre_label: '', centre_source: null, radius_km: null, total: 0, level: null, users: null, refreshed_at: null, status: 'NEVER' })] as never;
    open('/strategic-onboarding');
    expect([cell('level').dataset.value, cell('users').dataset.value]).toEqual(['', '']);
    expect(cell('level')).toHaveTextContent('');
    expect(cell('centre_label')).toHaveAttribute('data-value', '');
    expect(cell('radius_km')).toHaveAttribute('data-value', '');
    expect(cell('status')).toHaveAttribute('data-value', 'Not made yet');
  });

  it('link to the partner and the CRM from the menu', async () => {
    const visit = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    open('/strategic-onboarding');
    fireEvent.click(screen.getByRole('button', { name: 'Options for Asha Pottery' }));
    expect(screen.queryByRole('menuitem', { name: t('strategic.anchor.openCrm') })).toBeNull();
    fireEvent.click(await screen.findByRole('menuitem', { name: t('strategic.anchor.openPartner') }));
    expect(visit).toHaveBeenCalledWith('https://onboarding.example.com/hosts/1', '_blank', 'noopener,noreferrer');
    visit.mockRestore();
  });
});

describe("one partner's nearby list", () => {
  const LIST = '/strategic-onboarding/hosts?anchor=host-1';

  it('opens from the name, the row or the menu, and goes back to the tab', async () => {
    open('/strategic-onboarding');
    fireEvent.click(screen.getByTestId('nearby-anchor-host-1'));
    expect(address()).toBe(LIST);
    expect(screen.getByTestId('mapping')).toHaveAttribute('data-anchor', 'host-1');
    expect(screen.getByTestId('mapping')).toHaveAttribute('data-table', 'onboarding.strategic-nearby');
    expect(screen.queryByRole('tab')).toBeNull();
    fireEvent.click(screen.getByTestId('strategic-back'));
    expect(address()).toBe('/strategic-onboarding/hosts');
    fireEvent.click(screen.getByRole('button', { name: 'row' }));
    expect(address()).toBe(LIST);
    fireEvent.click(screen.getByTestId('strategic-back'));
    fireEvent.click(screen.getByRole('button', { name: 'Options for Asha Pottery' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: t('strategic.nearby.anchors.open') }));
    expect(address()).toBe(LIST);
  });

  it('opens straight from a shared link without a tab', () => {
    open('/strategic-onboarding?anchor=venue%201');
    expect(screen.getByTestId('mapping')).toHaveAttribute('data-anchor', 'venue 1');
  });
});

describe('the automatic update', () => {
  const settings = (over: object = {}) => ({
    __typename: 'StrategicNearbySettings',
    auto_refresh: true,
    every_days: 2,
    run_time: '06:00',
    default_radius_km: 5,
    target_hosts: 3,
    target_venues: 3,
    target_users: 100,
    next_run_at: '2026-12-20T00:30:00.000Z',
    running: false,
    last_finished_at: '2026-12-18T00:40:00.000Z',
    last_mapped: 14,
    last_failed: 1,
    ...over,
  });
  const read = (over: object = {}): MockedResponse => ({ request: { query: NEARBY_SETTINGS }, result: { data: { strategicNearbySettings: settings(over) } } });
  const save = (result: MockedResponse['result']): MockedResponse => ({
    request: { query: UPDATE_NEARBY_SETTINGS, variables: { input: { auto_refresh: true, every_days: 3, run_time: '06:00', default_radius_km: 5, target_hosts: 3, target_venues: 3, target_users: 100 } } },
    result,
  });
  const start = (...mocks: MockedResponse[]) => {
    open('/strategic-onboarding', mocks);
    fireEvent.click(screen.getByTestId('nearby-settings-open'));
  };
  const status = async () => screen.findByTestId('nearby-run-status');
  const change = async () => {
    fireEvent.change(await screen.findByTestId('nearby-every-days'), { target: { value: '3' } });
    fireEvent.click(screen.getByTestId('nearby-settings-save'));
  };

  it('says when it runs next and how the last run went, and saves a change', async () => {
    start(read(), save({ data: { updateStrategicNearbySettings: settings({ every_days: 3 }) } }));
    expect(await status()).toHaveTextContent(/Next update .*2026/);
    expect(await status()).toHaveTextContent(/14 lists updated, 1 failed/);
    await change();
    expect(await screen.findByText(t('strategic.nearby.settings.saved'))).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('nearby-settings-form')).toBeNull());
  });

  it('stays open with the reason when the save is refused', async () => {
    start(read(), save({ errors: [new GraphQLError('Not allowed')] }));
    await change();
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.getByTestId('nearby-settings-form')).toBeInTheDocument();
  });

  it('says when it is off and has never run', async () => {
    start(read({ auto_refresh: false, next_run_at: null, last_finished_at: null }));
    expect(await status()).toHaveTextContent(t('strategic.nearby.settings.off'));
    expect(await status()).not.toHaveTextContent(/Last update/);
  });

  it('says when one is running', async () => {
    start(read({ running: true }));
    expect(await status()).toHaveTextContent(t('strategic.nearby.settings.running'));
  });

  it('offers no form when the settings cannot be read, and closes', async () => {
    start({ request: { query: NEARBY_SETTINGS }, result: { errors: [new GraphQLError('Not allowed')] } });
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('nearby-settings-form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.close') }));
    await waitFor(() => expect(screen.queryByText('Not allowed')).toBeNull());
  });
});
