import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { nearbyShade } from '@duncit/utils';

import type { NearbyAreaUser, NearbyMap } from '@/features/nearby/nearbyTypes';
import * as docs from '@/graphql/strategicNearby';
import { gqlRequest } from '@/services/graphql.client';
import { areaUser, nearbyMap, nearbyServer, neverMade, zone } from '@/test-nearby-fixture';
import type { Answer, Answers } from '@/test-strategic-fixture';
import { renderWithTheme } from '@/test-utils';
import { NearbyPanel } from '../lead/tabs/nearby/NearbyPanel';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ push: jest.fn(), navigate: jest.fn() }),
}));

/** Lead › Nearby: how ready the zone is, the users behind its count, and which kind the list shows. */

const request = gqlRequest as jest.Mock;
const serve = (over?: Answers) => request.mockImplementation(nearbyServer(over));
const callsTo = (doc: unknown) =>
  request.mock.calls.filter(([sent]) => sent === doc).map(([, vars]) => vars);
const users = (answer: Answer): Answers => [[docs.CrmAppNearbyAreaUsersDocument, answer]];
const page =
  (rows: NearbyAreaUser[], total = rows.length): Answer =>
  () => ({ strategicNearbyAreaUsersTable: { rows, total } });

const settle = (ms = 800) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await settle();
};
const open = async (over: Partial<NearbyMap> = {}) => {
  renderWithTheme(<NearbyPanel map={nearbyMap(over)} onMap={jest.fn()} />);
  await settle();
};
const within_ = (testID: string) => within(screen.getByTestId(testID));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  serve();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('how ready the zone is', () => {
  it('says its level, what holds it back and each of the three against its target', async () => {
    await open({ area: zone() });
    const card = within_('nearby-readiness');
    expect(card.getByText('Level 7 of 12, Partly ready')).toBeOnTheScreen();
    expect(card.getByText(/^Short of: /)).toBeOnTheScreen();
    expect(within_('nearby-pillar-hosts').getByText('2 of 3')).toBeOnTheScreen();
    expect(within_('nearby-pillar-hosts').getByText(/5 .*onboard/)).toBeOnTheScreen();
    expect(within_('nearby-pillar-venues').getByText(/1 .*onboard/)).toBeOnTheScreen();
    expect(within_('nearby-pillar-users').getByText('60 of 100')).toBeOnTheScreen();
    expect(within_('nearby-pillar-users').getByText(/40.*30/)).toBeOnTheScreen();
    expect(screen.getByTestId('nearby-city-only')).toHaveTextContent(/12.*Mumbai/);
    expect(screen.getByTestId('nearby-shade-7')).toHaveProp('aria-selected', true);
    expect(screen.getByTestId('nearby-shade-6')).toHaveProp('aria-selected', false);
    expect(screen.getAllByTestId(/^nearby-shade-/)).toHaveLength(12);
  });

  it('says a ready zone has everything, and leaves out what does not apply', async () => {
    await open({ area: zone({ level: 12, hosts: 3, users: 140, city_only_users: 0 }) });
    expect(screen.getByText('Level 12 of 12, Ready')).toBeOnTheScreen();
    expect(screen.queryByText(/^Short of: /)).toBeNull();
    expect(screen.queryByTestId('nearby-city-only')).toBeNull();
  });

  it('says a list counted before the benchmark needs making again', async () => {
    await open({ area: null });
    expect(screen.getByTestId('nearby-readiness')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-scale')).toBeNull();
    expect(screen.queryByTestId('nearby-view-users')).toBeNull();
  });

  it('says nothing about a list never made', async () => {
    renderWithTheme(<NearbyPanel map={neverMade()} onMap={jest.fn()} />);
    await settle();
    expect(screen.queryByTestId('nearby-readiness')).toBeNull();
  });

  it('fills the circle on the map with the level’s shade', async () => {
    await open({ area: zone({ level: 3 }) });
    await press('nearby-toggle-map');
    const { html } = screen.getByTestId('strategic-map').props.source;
    // Level 3 of a band of four is the band's own colour, so the circle is the theme's red itself.
    const red = /"area":"(#[0-9a-f]{6})"/.exec(html)?.[1] ?? '';
    expect(nearbyShade(3, { LOW: red, MEDIUM: red, HIGH: red })).toBe(red);
    const shade = screen.queryByTestId('nearby-shade-3');
    expect(shade).toHaveStyle({ backgroundColor: red });
  });

  it('gives the counts but no names to somebody who may only read', async () => {
    await open({ area: zone(), can_manage: false });
    expect(within_('nearby-pillar-users').getByText('60 of 100')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-view-users')).toBeNull();
  });
});

describe('the users behind the count', () => {
  it('lists each with why they count, the most bookings first, and closes', async () => {
    serve(
      users(
        page([
          areaUser(),
          areaUser({
            id: 'user-2',
            name: '',
            username: 'chirag',
            city: '',
            area: '',
            booked: false,
            bookings: 0,
            last_booked_at: null,
          }),
          areaUser({ id: 'user-3', name: 'Kiran Test', username: '', selected: false }),
        ]),
      ),
    );
    await open({ area: zone() });
    expect(callsTo(docs.CrmAppNearbyAreaUsersDocument)).toEqual([]);
    await press('nearby-view-users');
    expect(callsTo(docs.CrmAppNearbyAreaUsersDocument)[0]).toMatchObject({
      anchor_id: 'anchor-1',
      query: { sort_by: 'bookings', sort_dir: 'desc' },
    });
    const first = within_('area-user-user-1');
    expect(first.getByText('Bina Test')).toBeOnTheScreen();
    expect(first.getByText('@bina')).toBeOnTheScreen();
    expect(first.getByText('Andheri West, Mumbai')).toBeOnTheScreen();
    expect(first.getByText('Booked here, Picked this area')).toBeOnTheScreen();
    expect(first.getByText(/^Bookings here: 2\. Last booked: /)).toBeOnTheScreen();
    const second = within_('area-user-user-2');
    expect(second.getByText('chirag')).toBeOnTheScreen();
    expect(second.getByText('Picked this area')).toBeOnTheScreen();
    expect(second.getByText('Bookings here: 0')).toBeOnTheScreen();
    expect(within_('area-user-user-3').getByText('Booked here')).toBeOnTheScreen();
    expect(within_('area-user-user-3').queryByText(/^@/)).toBeNull();
    await press('nearby-users-sheet-close');
    expect(screen.queryByTestId('nearby-users-sheet')).toBeNull();
  });

  it('reads the next page, and its own file says why each is counted', async () => {
    const paged: Answer = ({ query }) =>
      page(
        query.page === 1
          ? [areaUser()]
          : [areaUser({ id: 'user-2', name: 'Chirag Test', booked: false, last_booked_at: null })],
        2,
      )({});
    serve(users(paged));
    await open({ area: zone() });
    await press('nearby-view-users');
    await press('nearby-users-more');
    expect(screen.getByTestId('area-user-user-2')).toBeOnTheScreen();
    expect(screen.queryByTestId('nearby-users-more')).toBeNull();

    const write = jest.requireMock('expo-file-system/legacy').writeAsStringAsync as jest.Mock;
    await press('nearby-users-tools-open');
    await press('nearby-users-tools-download-loaded-csv');
    const [header, first, second] = String(write.mock.calls[0]?.[1]).split(/\r?\n/);
    for (const title of [
      'Name',
      'City',
      'Area',
      'Booked here',
      'Picked this area',
      'Bookings here',
      'Last booked',
    ])
      expect(header).toContain(title);
    for (const cell of ['Bina Test', 'Mumbai', 'Andheri West', 'Booked here, Picked this area'])
      expect(first).toContain(cell);
    expect(second).toContain('Chirag Test');
    expect(second).not.toContain('Booked here');
  });

  it('says when there is nobody, and why the list could not be read', async () => {
    let down = false;
    serve(
      users((vars) => {
        if (down) throw new Error('Not allowed.');
        return page([])(vars);
      }),
    );
    await open({ area: zone() });
    await press('nearby-view-users');
    expect(screen.getByText('No users in this zone yet.')).toBeOnTheScreen();
    await press('nearby-users-sheet-close');
    down = true;
    await press('nearby-view-users');
    expect(screen.getByText('Not allowed.')).toBeOnTheScreen();
    down = false;
    await press('state-retry');
    expect(screen.queryByText('Not allowed.')).toBeNull();
  });
});

describe('which kind the list shows', () => {
  const only = (value: string) => [{ field: 'entity_type', op: 'eq', value }];
  const lastList = () => callsTo(docs.CrmAppNearbyMatchesTableDocument).at(-1);
  const around = (entity_type: 'HOST' | 'VENUE' | 'COMMUNITY'): Partial<NearbyMap> => ({
    anchor: { ...nearbyMap().anchor, entity_type },
    total: 9,
    hosts: 4,
    venues: 5,
  });

  it.each([
    ['VENUE', 'HOST'],
    ['HOST', 'VENUE'],
  ] as const)('opens a %s on its %s list, on the list and the map alike', async (anchor, view) => {
    await open(around(anchor));
    expect(screen.getByTestId(`nearby-view-${view}`)).toHaveProp('aria-checked', true);
    expect(lastList()?.query.filters).toEqual(only(view));
    await press('nearby-toggle-map');
    expect(callsTo(docs.CrmAppNearbyMapPinsDocument).at(-1)?.query.filters).toEqual(only(view));
  });

  it('opens anybody else on everybody, and narrows when a kind is picked, letting go of the pick', async () => {
    await open(around('COMMUNITY'));
    expect(screen.getByText('Everybody (9)')).toBeOnTheScreen();
    expect(screen.getByText('Hosts (4)')).toBeOnTheScreen();
    expect(lastList()?.query.filters ?? []).toEqual([]);
    await press('nearby-row-v1');
    expect(screen.getByTestId('nearby-selected')).toBeOnTheScreen();
    await press('nearby-view-VENUE');
    expect(screen.queryByTestId('nearby-selected')).toBeNull();
    expect(lastList()?.query.filters).toEqual(only('VENUE'));
  });
});
