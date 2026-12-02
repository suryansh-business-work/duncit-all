import { describe, expect, it } from 'vitest';
import {
  isKitchenSessionEnded,
  KITCHEN_BOARD_STATUSES,
  KITCHEN_LATE_AFTER_MINUTES,
  KITCHEN_SESSION_ENDED,
  KITCHEN_URGENT_AFTER_MINUTES,
  kitchenBoardColumns,
  kitchenClockSkew,
  kitchenColumnLabel,
  kitchenLastSignInText,
  kitchenMoney,
  kitchenNextStep,
  kitchenTableLabel,
  kitchenUrgency,
  kitchenWaitLabel,
  kitchenWaitMinutes,
  MOVE_VENUE_KITCHEN_ORDER_MUTATION,
  REMOVE_VENUE_KITCHEN_LOGIN_MUTATION,
  SET_VENUE_KITCHEN_LOGIN_MUTATION,
  SIGN_IN_VENUE_KITCHEN_MUTATION,
  VENUE_KITCHEN_BOARD_QUERY,
  VENUE_KITCHEN_LOGINS_QUERY,
  VENUE_KITCHEN_ROLES,
  VENUE_KITCHEN_SCREEN_QUERY,
  venueKitchenPath,
  venueKitchenRoleFromParam,
  venueKitchenRoleHint,
  venueKitchenRoleLabel,
  venueKitchenSessionKey,
  type VenueKitchenOrder,
} from '../src/venue-kitchen';

// The key with its variables, so a test reads exactly which sentence was asked for.
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key;

const order = (over: Partial<VenueKitchenOrder> = {}): VenueKitchenOrder => ({
  id: 'o1',
  order_no: 'F-1001',
  status: 'PLACED',
  table_label: 'T4',
  note: '',
  customer_name: 'Asha',
  customer_phone: null,
  items: [{ name: 'Masala dosa', diet: 'VEG', quantity: 2, line_total: null }],
  total: null,
  currency_symbol: '₹',
  paid_at: '2026-12-02T10:00:00.000Z',
  created_at: '2026-12-02T09:59:00.000Z',
  ...over,
});

const MINUTE = 60_000;
const PAID_AT = Date.parse('2026-12-02T10:00:00.000Z');

// What the server sends a chef's screen and a manager's (venueKitchen.constants.ts decides).
const CHEF_MOVES = ['ACCEPTED', 'PREPARING', 'READY'] as const;
const MANAGER_MOVES = ['ACCEPTED', 'PREPARING', 'READY', 'SERVED'] as const;

describe('the step a screen offers', () => {
  it('lists the four roles in the order the owner card shows them', () => {
    expect(VENUE_KITCHEN_ROLES).toEqual(['OWNER', 'MANAGER', 'CHEF', 'KITCHEN']);
  });

  it('offers the next step on the path when the board allows it — a chef up to ready', () => {
    expect(kitchenNextStep(CHEF_MOVES, { status: 'PLACED' })).toBe('ACCEPTED');
    expect(kitchenNextStep(CHEF_MOVES, { status: 'PREPARING' })).toBe('READY');
    // Handing food over is front of house: the chef's screen stops at ready.
    expect(kitchenNextStep(CHEF_MOVES, { status: 'READY' })).toBeNull();
  });

  it('offers nothing on a display-only screen', () => {
    for (const status of KITCHEN_BOARD_STATUSES) expect(kitchenNextStep([], { status })).toBeNull();
  });

  it('offers serving to a screen allowed it, and nothing past the end of the path or off it', () => {
    expect(kitchenNextStep(MANAGER_MOVES, { status: 'READY' })).toBe('SERVED');
    expect(kitchenNextStep(MANAGER_MOVES, { status: 'SERVED' })).toBeNull();
    expect(kitchenNextStep(MANAGER_MOVES, { status: 'CANCELLED' })).toBeNull();
  });
});

describe('screen links', () => {
  it('builds one Partners console path per venue and role', () => {
    expect(venueKitchenPath('64b7f0c2a1e4c9d3f0a1b2c3', 'CHEF')).toBe('/kitchen/64b7f0c2a1e4c9d3f0a1b2c3/chef');
    expect(venueKitchenPath('a/b', 'OWNER')).toBe('/kitchen/a%2Fb/owner');
  });

  it('reads the role back from the link, in any case, and refuses anything else', () => {
    expect(venueKitchenRoleFromParam('manager')).toBe('MANAGER');
    expect(venueKitchenRoleFromParam('KITCHEN')).toBe('KITCHEN');
    expect(venueKitchenRoleFromParam('waiter')).toBeNull();
    expect(venueKitchenRoleFromParam('')).toBeNull();
    expect(venueKitchenRoleFromParam(undefined)).toBeNull();
  });

  it('keeps one stored session per venue and role, so two screens on one device do not share one', () => {
    expect(venueKitchenSessionKey('v1', 'CHEF')).toBe('duncit.kitchen.v1.CHEF');
    expect(venueKitchenSessionKey('v1', 'CHEF')).not.toBe(venueKitchenSessionKey('v1', 'KITCHEN'));
  });
});

describe('the board', () => {
  it('splits orders into its four columns, oldest first, keeping empty columns', () => {
    const late = order({ id: 'late', paid_at: '2026-12-02T10:05:00.000Z' });
    const early = order({ id: 'early', paid_at: '2026-12-02T10:01:00.000Z' });
    const cooking = order({ id: 'cooking', status: 'PREPARING' });
    const columns = kitchenBoardColumns([late, cooking, early]);
    expect(columns.map((column) => column.status)).toEqual(['PLACED', 'ACCEPTED', 'PREPARING', 'READY']);
    expect(columns[0].orders.map((row) => row.id)).toEqual(['early', 'late']);
    expect(columns[1].orders).toEqual([]);
    expect(columns[2].orders.map((row) => row.id)).toEqual(['cooking']);
  });

  it('counts the wait from payment, falling back to when the order was placed', () => {
    expect(kitchenWaitMinutes(order(), PAID_AT + 12 * MINUTE + 59_000)).toBe(12);
    expect(kitchenWaitMinutes(order({ paid_at: null }), PAID_AT + 5 * MINUTE)).toBe(6);
  });

  it('never shows a negative wait when the device clock is behind', () => {
    expect(kitchenWaitMinutes(order(), PAID_AT - 3 * MINUTE)).toBe(0);
  });

  it('shows no wait, and sorts first, an order whose time cannot be read', () => {
    const unreadable = order({ id: 'unreadable', paid_at: null, created_at: 'not a date' });
    expect(kitchenWaitMinutes(unreadable, PAID_AT)).toBe(0);
    expect(kitchenBoardColumns([order(), unreadable])[0].orders.map((row) => row.id)).toEqual(['unreadable', 'o1']);
    // Whichever side of the comparison it lands on, it still comes first.
    expect(kitchenBoardColumns([unreadable, order()])[0].orders.map((row) => row.id)).toEqual(['unreadable', 'o1']);
  });

  it('turns a card amber, then red, at the two thresholds', () => {
    expect(kitchenUrgency(KITCHEN_LATE_AFTER_MINUTES - 1)).toBe('fresh');
    expect(kitchenUrgency(KITCHEN_LATE_AFTER_MINUTES)).toBe('late');
    expect(kitchenUrgency(KITCHEN_URGENT_AFTER_MINUTES - 1)).toBe('late');
    expect(kitchenUrgency(KITCHEN_URGENT_AFTER_MINUTES)).toBe('urgent');
  });

  it('measures how far the device clock is from the server, and ignores a server time it cannot read', () => {
    expect(kitchenClockSkew('2026-12-02T10:00:30.000Z', PAID_AT)).toBe(30_000);
    expect(kitchenClockSkew('not a date', PAID_AT)).toBe(0);
  });

  it('knows a sign-in that has ended from any other failure', () => {
    expect(isKitchenSessionEnded({ errors: [{ message: 'x', extensions: { code: KITCHEN_SESSION_ENDED } }] })).toBe(true);
    expect(isKitchenSessionEnded({ errors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }] })).toBe(false);
    expect(isKitchenSessionEnded(new Error('Failed to fetch'))).toBe(false);
  });
});

describe('screen words', () => {
  it('names each role and what its screen does', () => {
    expect(venueKitchenRoleLabel(t, 'CHEF')).toBe('venueFoodOwner.kitchen.role.CHEF');
    expect(venueKitchenRoleHint(t, 'KITCHEN')).toBe('venueFoodOwner.kitchen.roleHint.KITCHEN');
  });

  it('heads each column with the kitchen word, and shows an unknown status as itself', () => {
    expect(kitchenColumnLabel(t, 'PREPARING')).toBe('venueFoodOwner.board.column.PREPARING');
    expect(kitchenColumnLabel(t, 'SERVED')).toBe('SERVED');
  });

  it('says how long an order waited and where it goes', () => {
    expect(kitchenWaitLabel(t, 7)).toBe('venueFoodOwner.board.waited {"minutes":7}');
    expect(kitchenTableLabel(t, { table_label: 'T4' })).toBe('venueFoodOwner.board.table {"table":"T4"}');
    expect(kitchenTableLabel(t, { table_label: '' })).toBe('venueFoodOwner.board.noTable');
  });

  it('draws money only when the role was sent it', () => {
    expect(kitchenMoney(240, '₹')).toBe('₹240.00');
    expect(kitchenMoney(0, '₹')).toBe('₹0.00');
    expect(kitchenMoney(null, '₹')).toBe('');
    expect(kitchenMoney(undefined, '₹')).toBe('');
  });

  it('tells the owner whether a login is set and when it was last used', () => {
    const format = (iso: string) => `at ${iso}`;
    expect(kitchenLastSignInText(t, { configured: false, last_sign_in_at: null }, format)).toBe('venueFoodOwner.kitchen.notSet');
    expect(kitchenLastSignInText(t, { configured: true, last_sign_in_at: null }, format)).toBe(
      'venueFoodOwner.kitchen.neverSignedIn',
    );
    expect(kitchenLastSignInText(t, { configured: true, last_sign_in_at: '2026-12-02' }, format)).toBe(
      'venueFoodOwner.kitchen.lastSignIn {"when":"at 2026-12-02"}',
    );
  });
});

describe('the screen documents', () => {
  it('each name the operation the server answers, with balanced selections', () => {
    const names = [
      VENUE_KITCHEN_LOGINS_QUERY,
      SET_VENUE_KITCHEN_LOGIN_MUTATION,
      REMOVE_VENUE_KITCHEN_LOGIN_MUTATION,
      VENUE_KITCHEN_SCREEN_QUERY,
      SIGN_IN_VENUE_KITCHEN_MUTATION,
      VENUE_KITCHEN_BOARD_QUERY,
      MOVE_VENUE_KITCHEN_ORDER_MUTATION,
    ].map((doc) => {
      expect(doc.split('{').length).toBe(doc.split('}').length);
      return /^\s*(?:query|mutation) (\w+)/.exec(doc)?.[1];
    });
    expect(names).toEqual([
      'VenueKitchenLogins',
      'SetVenueKitchenLogin',
      'RemoveVenueKitchenLogin',
      'VenueKitchenScreen',
      'SignInVenueKitchen',
      'VenueKitchenBoard',
      'MoveVenueKitchenOrder',
    ]);
  });

  it('never asks for a password back, and reads the board and a move with the same order fields', () => {
    for (const doc of [VENUE_KITCHEN_LOGINS_QUERY, SET_VENUE_KITCHEN_LOGIN_MUTATION, REMOVE_VENUE_KITCHEN_LOGIN_MUTATION]) {
      expect(doc).not.toMatch(/password/);
    }
    for (const doc of [VENUE_KITCHEN_BOARD_QUERY, MOVE_VENUE_KITCHEN_ORDER_MUTATION]) {
      expect(doc).toContain('items { name diet quantity line_total }');
      expect(doc).toContain('customer_phone');
      expect(doc).toContain('paid_at');
    }
    // The board says which steps its screen may take: the role table lives on the server alone.
    expect(VENUE_KITCHEN_BOARD_QUERY).toContain('moves_to');
  });
});
