import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { logs } from '@duncit/logs';
import { STUDIO_OPTION_LIST, VENUE_SMART_FLAGS } from '@duncit/utils';
import type { VenueSmartHostProps } from '@duncit/venue-smart/common';
import type { VenueLiveServer } from '@duncit/venue-smart/cameras';
import type { ToolTabControl } from '@duncit/venue-smart/pos';

import VenueSmartPage, { type VenueSmartTool } from '..';
import DateField from '../../../components/DateField';
import { SELECTED_VENUE_KEY } from '../../../hooks/useSelectedVenue';
import { getSocketUrl } from '../../../lib/socket-url';
import { PLANS_PATH, POS_SETTINGS_PATH, smartOption, type SmartOptionKey } from '../smartOptions';

/**
 * The tools themselves are @duncit/venue-smart's, with their own suites. They
 * are stubbed to print what this page hands them (venue, id, tab) and to fire
 * the host's callbacks, so this suite covers the page's own job: the header,
 * the venue picker and its states, the URL-held tab, and where a tool's link goes.
 */
type StubProps = Partial<VenueSmartHostProps> & {
  venueId?: string;
  tableId?: string;
  cameraId?: string;
  onOpenSettings?: () => void;
  openBillId?: string | null;
  billsTab?: ToolTabControl;
  boardTab?: ToolTabControl;
  settingsTab?: ToolTabControl;
  sectionTab?: ToolTabControl;
  DateField?: unknown;
  live?: VenueLiveServer;
  posOrigin?: string;
};

const h = vi.hoisted(() => ({
  query: { data: undefined as unknown, loading: false, error: undefined as undefined | { message: string } },
  props: {} as Record<string, StubProps>,
  /** The flags of tools the venue's plan does not have. */
  locked: [] as string[],
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => h.query,
}));

const { stub } = vi.hoisted(() => ({
  stub: (name: string) =>
    function Tool(props: StubProps) {
      h.props[name] = props;
      const tab = props.billsTab ?? props.boardTab ?? props.settingsTab ?? props.sectionTab;
      return (
        <section data-testid={`stub-${name}`}>
          <span data-testid={`stub-${name}-target`}>{props.venueId ?? props.tableId ?? props.cameraId}</span>
          {tab ? <span data-testid={`stub-${name}-tab`}>{tab.value ?? 'none'}</span> : null}
          {tab ? <button type="button" onClick={() => tab.onChange('staff')}>Switch tab</button> : null}
          <button type="button" onClick={() => props.onNavigate?.({ to: 'table', id: 't 9' })}>Open table</button>
          <button type="button" onClick={() => props.onNavigate?.({ to: 'camera', id: 'cam-4' })}>Open camera</button>
          <button type="button" onClick={() => props.onNavigate?.({ to: 'bill', id: 'o-7', venueId: 'v1' })}>View order</button>
          {props.onOpenSettings ? <button type="button" onClick={props.onOpenSettings}>Open settings</button> : null}
        </section>
      );
    },
}));

vi.mock('@duncit/venue-smart/pos', async (orig) => ({ ...(await orig<object>()), VenueSmartPos: stub('pos') }));
vi.mock('@duncit/venue-smart/plans', () => ({
  VenuePlans: stub('plans'),
  PlanLock: ({ flags, onSeePlans, children }: { flags: readonly string[]; onSeePlans: () => void; children: ReactNode }) =>
    flags.some((flag) => h.locked.includes(flag)) ? (
      <button type="button" onClick={onSeePlans}>
        See plans
      </button>
    ) : (
      children
    ),
}));
vi.mock('@duncit/venue-smart/kitchen', () => ({ VenueSmartKitchen: stub('kitchen') }));
vi.mock('@duncit/venue-smart/pos-settings', () => ({ VenueSmartPosSettings: stub('pos-settings') }));
vi.mock('@duncit/venue-smart/tables', () => ({ VenueSmartTables: stub('tables'), VenueSmartTable: stub('table') }));
vi.mock('@duncit/venue-smart/devices', () => ({ VenueSmartDevices: stub('devices') }));
vi.mock('@duncit/venue-smart/cameras', () => ({ VenueSmartCameras: stub('cameras'), VenueSmartCamera: stub('camera') }));
vi.mock('@duncit/venue-smart/live-desk', () => ({ VenueSmartLiveDesk: stub('live-desk') }));
vi.mock('@duncit/venue-smart/insights', () => ({ VenueSmartInsights: stub('insights') }));
vi.mock('@duncit/venue-smart/reputation', async (orig) => ({ ...(await orig<object>()), VenueSmartReputation: stub('reputation') }));

const venue = (id: string, name: string, offersFood = true) => ({ __typename: 'Venue', id, venue_name: name, city: 'Pune', status: 'APPROVED', offers_food: offersFood });

const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
};

const Back = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Browser back
    </button>
  );
};

const ROUTES: ReadonlyArray<readonly [string, VenueSmartTool]> = [
  ['/venues/plans', 'plans'],
  ['/venues/smart/live-desk', 'live-desk'],
  ['/venues/smart/pos', 'pos'],
  ['/venues/smart/kitchen', 'kitchen'],
  ['/venues/smart/pos-settings', 'pos-settings'],
  ['/venues/smart/tables', 'tables'],
  ['/venues/smart/tables/:id', 'table'],
  ['/venues/smart/devices', 'devices'],
  ['/venues/smart/cameras', 'cameras'],
  ['/venues/smart/cameras/:id', 'camera'],
  ['/venues/smart/insights', 'insights'],
  ['/venues/smart/reputation', 'reputation'],
];

/** The pages at their mWeb paths, opened at `entries`' last entry, with every page printing where it is. */
const open = (entries: string[], extra?: { path: string; tool: VenueSmartTool }) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        {ROUTES.map(([path, tool]) => (
          <Route
            key={path}
            path={path}
            element={
              <>
                <VenueSmartPage tool={tool} />
                <Where />
                <Back />
              </>
            }
          />
        ))}
        {extra ? <Route path={extra.path} element={<VenueSmartPage tool={extra.tool} />} /> : null}
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  h.query = { data: { myVenues: [venue('v1', 'Blue Kettle')] }, loading: false, error: undefined };
  h.props = {};
  h.locked = [];
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('Venue Smart pages on mWeb', () => {
  it.each([
    ['plans', 'plans', '/venues/plans', 'Plans'],
    ['live-desk', 'smart-live-desk', '/venues/smart/live-desk', 'Live Desk'],
    ['pos', 'smart-pos', '/venues/smart/pos', 'POS counter'],
    ['kitchen', 'smart-kitchen', '/venues/smart/kitchen', 'Kitchen orders'],
    ['pos-settings', 'smart-pos-settings', '/venues/smart/pos-settings', 'POS settings'],
    ['tables', 'smart-tables', '/venues/smart/tables', 'Tables'],
    ['devices', 'smart-devices', '/venues/smart/devices', 'Phones and tablets'],
    ['cameras', 'smart-cameras', '/venues/smart/cameras', 'Cameras'],
    ['insights', 'smart-insights', '/venues/smart/insights', 'Reports'],
    ['reputation', 'smart-reputation', '/venues/smart/reputation', 'Reviews & ratings'],
  ] as const)('%s: the catalogue option’s title, the picked venue, then its tool with mWeb’s logger', (tool, key: SmartOptionKey, path, title) => {
    expect(smartOption(key).path).toBe(path);
    open([path]);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `About ${title}` })).toBeInTheDocument();
    expect(screen.getByTestId('venue-switcher-single')).toBeInTheDocument();
    expect(screen.getByTestId(`stub-${tool}-target`)).toHaveTextContent('v1');
    expect(h.props[tool].logger).toBe(logs.mWeb);
  });

  it('gives the Plans page this app’s own address for the POS link', () => {
    open(['/venues/plans']);
    expect(h.props.plans.posOrigin).toBe(globalThis.location.origin);
  });

  it('sends an owner whose plan lacks a tool to the plans, and mounts no tool', () => {
    h.locked = [VENUE_SMART_FLAGS.POS];
    open(['/venues/smart/pos']);
    expect(screen.queryByTestId('stub-pos')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'See plans' }));
    expect(screen.getByTestId('where')).toHaveTextContent(PLANS_PATH);
    expect(screen.getByTestId('stub-plans-target')).toHaveTextContent('v1');
  });

  it('keeps the Reviews & ratings section in the URL, and gives the tool no Google return (Google comes back to the console)', () => {
    open(['/venues/smart/reputation?selectedtab=feedback']);
    expect(screen.getByTestId('stub-reputation-tab')).toHaveTextContent('feedback');
    expect(h.props.reputation.venueId).toBe('v1');
    expect(h.props.reputation).not.toHaveProperty('googleReturn');
    fireEvent.click(screen.getByRole('button', { name: 'Switch tab' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/reputation?selectedtab=staff');
  });

  it('hands Reports mWeb’s own date picker, the one the wallet statement uses', () => {
    open(['/venues/smart/insights']);
    expect(h.props.insights.DateField).toBe(DateField);
  });

  it('hands the live camera picture the socket server every mWeb socket uses, with the sign-in read each time', () => {
    open(['/venues/smart/cameras']);
    const { live } = h.props.cameras;
    expect(live?.origin).toBe(getSocketUrl());
    expect(live?.token()).toBeNull();
    localStorage.setItem('token', 'owner-token');
    expect(live?.token()).toBe('owner-token');
    fireEvent.click(screen.getByRole('button', { name: 'Open camera' }));
    expect(h.props.camera.live).toBe(live);
  });

  it('tells an owner with no venue so, and mounts no tool', () => {
    h.query = { data: { myVenues: [] }, loading: false, error: undefined };
    open(['/venues/smart/tables']);
    expect(screen.getByText('You have no venues yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('stub-tables')).toBeNull();
  });

  it('shows the loader until the venues are in, then nothing of the tool', () => {
    h.query = { data: undefined, loading: true, error: undefined };
    open(['/venues/smart/devices']);
    expect(screen.getByTestId('venue-page-frame-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('stub-devices')).toBeNull();
  });

  it('says why the venues did not load, and mounts no tool', () => {
    h.query = { data: undefined, loading: false, error: { message: 'Venues are down' } };
    open(['/venues/smart/cameras']);
    expect(screen.getByTestId('venue-page-frame-error')).toHaveTextContent('Venues are down');
    expect(screen.queryByTestId('stub-cameras')).toBeNull();
  });

  it('opens on the venue picked before, and remounts the tool for the venue switched to', () => {
    localStorage.setItem(SELECTED_VENUE_KEY, 'v2');
    h.query = { data: { myVenues: [venue('v1', 'Blue Kettle'), venue('v2', 'Green Fork')] }, loading: false, error: undefined };
    open(['/venues/smart/tables']);
    expect(screen.getByTestId('stub-tables-target')).toHaveTextContent('v2');
    fireEvent.mouseDown(within(screen.getByTestId('venue-switcher')).getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: /Blue Kettle/ }));
    expect(screen.getByTestId('stub-tables-target')).toHaveTextContent('v1');
    expect(localStorage.getItem(SELECTED_VENUE_KEY)).toBe('v1');
  });

  it.each(['pos', 'kitchen', 'pos-settings'] as const)('%s: a venue that serves no food gets the way to Food Settings, not the tool', (tool) => {
    h.query = { data: { myVenues: [venue('v1', 'Blue Kettle', false)] }, loading: false, error: undefined };
    open([`/venues/smart/${tool}`]);
    const alert = screen.getByTestId(`venue-smart-${tool}-no-food`);
    expect(alert).toHaveTextContent('Venue Smart’s counter needs food switched on for this venue.');
    expect(screen.queryByTestId(`stub-${tool}`)).toBeNull();
    fireEvent.click(within(alert).getByRole('link', { name: 'Edit venue' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/food-settings');
  });

  it('mounts a floor tool for a venue that serves no food, which it does not need', () => {
    h.query = { data: { myVenues: [venue('v1', 'Blue Kettle', false)] }, loading: false, error: undefined };
    open(['/venues/smart/devices']);
    expect(screen.getByTestId('stub-devices-target')).toHaveTextContent('v1');
  });

  it('sends an owner from the counter to POS settings, the path the Studio catalogue lists', () => {
    expect(smartOption('smart-pos-settings').path).toBe(POS_SETTINGS_PATH);
    open(['/venues/smart/pos']);
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    expect(screen.getByTestId('where')).toHaveTextContent(POS_SETTINGS_PATH);
    expect(screen.getByTestId('stub-pos-settings')).toBeInTheDocument();
  });

  it.each(['pos', 'kitchen'] as const)('%s: starts on the tool’s own tab when the URL names none', (tool) => {
    open([`/venues/smart/${tool}`]);
    expect(screen.getByTestId(`stub-${tool}-tab`)).toHaveTextContent('none');
  });

  it('keeps the tab in the URL: opens on the linked tab, and a switch replaces the entry instead of adding one', () => {
    open(['/venues/smart/devices', '/venues/smart/pos-settings?from=menu&selectedtab=shifts']);
    expect(screen.getByTestId('stub-pos-settings-tab')).toHaveTextContent('shifts');
    fireEvent.click(screen.getByRole('button', { name: 'Switch tab' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/pos-settings?from=menu&selectedtab=staff');
    expect(screen.getByTestId('stub-pos-settings-tab')).toHaveTextContent('staff');
    // The switch replaced the entry, so one Back leaves the page.
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(screen.getByTestId('stub-devices')).toBeInTheDocument();
  });

  it('opens a table from the floor plan on its own page, whose Back returns to the floor plan', () => {
    open(['/venues/smart/tables']);
    fireEvent.click(screen.getByRole('button', { name: 'Open table' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/tables/t%209');
    expect(screen.getByTestId('venue-smart-table-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Table' })).toBeInTheDocument();
    expect(screen.getByTestId('stub-table-target')).toHaveTextContent('t 9');
    expect(h.props.table.logger).toBe(logs.mWeb);
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/venues\/smart\/tables$/);
    expect(screen.getByTestId('stub-tables')).toBeInTheDocument();
  });

  it('opens a table’s bill on the counter, and drops it when the owner picks another venue', () => {
    h.query = { data: { myVenues: [venue('v1', 'Blue Kettle'), venue('v2', 'Green Fork')] }, loading: false, error: undefined };
    localStorage.setItem(SELECTED_VENUE_KEY, 'v1');
    open(['/venues/smart/tables/t-1']);
    fireEvent.click(screen.getByRole('button', { name: 'View order' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/smart/pos?venue=v1&bill=o-7');
    expect(h.props.pos.openBillId).toBe('o-7');
    fireEvent.mouseDown(within(screen.getByTestId('venue-switcher')).getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: /Green Fork/ }));
    expect(h.props.pos.venueId).toBe('v2');
    expect(h.props.pos.openBillId).toBeNull();
  });

  it('opens a camera from the camera list on its own page, whose Back returns to the cameras', () => {
    open(['/venues/smart/cameras']);
    fireEvent.click(screen.getByRole('button', { name: 'Open camera' }));
    expect(screen.getByTestId('venue-smart-camera-page')).toBeInTheDocument();
    expect(screen.getByTestId('stub-camera-target')).toHaveTextContent('cam-4');
    fireEvent.click(screen.getByTestId('studio-page-header-back'));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/venues\/smart\/cameras$/);
  });

  it.each(['table', 'camera'] as const)('%s: reads an empty id when the route carries none', (tool) => {
    open(['/detail'], { path: '/detail', tool });
    expect(screen.getByTestId(`stub-${tool}-target`)).toBeEmptyDOMElement();
    expect(h.props[tool].tableId ?? h.props[tool].cameraId).toBe('');
  });
});

describe('smartOption', () => {
  it('reads every Venue Smart option the catalogue lists', () => {
    const smart = STUDIO_OPTION_LIST.VENUE.filter((option) => option.group === 'smart');
    expect(smart).toHaveLength(9);
    for (const option of smart) expect(smartOption(option.key as SmartOptionKey)).toBe(option);
  });

  it('fails loudly for an option the catalogue no longer has', () => {
    expect(() => smartOption('smart-gone' as SmartOptionKey)).toThrow('The Studio catalogue has no Venue Smart option "smart-gone".');
  });
});
