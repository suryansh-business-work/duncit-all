import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import type { VenueTableByQr } from '@duncit/utils';
import FoodCallStaff from '../FoodCallStaff';
import { CALL_VENUE_STAFF, VENUE_TABLE_BY_QR } from '../queries';

const TABLE: VenueTableByQr = { venue_id: 'v1', table_label: 'T4', can_call_staff: true };
const variables = { qrToken: 'tok-1' };

const tableMock = (table: VenueTableByQr | null): MockedResponse => ({
  request: { query: VENUE_TABLE_BY_QR, variables },
  result: { data: { venueTableByQr: table } },
});
const callMock = (already_called: boolean): MockedResponse => ({
  request: { query: CALL_VENUE_STAFF, variables },
  result: { data: { callVenueStaff: { called: !already_called, already_called } } },
});
const refusedMock = (code: string): MockedResponse => ({
  request: { query: CALL_VENUE_STAFF, variables },
  result: { errors: [new GraphQLError('refused', { extensions: { code } })] },
});

const renderCall = (mocks: MockedResponse[], url = '/venue/v1?table=T4&qr=tok-1') =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[url]}>
        <FoodCallStaff venueId="v1" />
      </MemoryRouter>
    </MockedProvider>,
  );

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const press = async () => fireEvent.click(await screen.findByRole('button', { name: 'Call a staff member' }));

beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('FoodCallStaff', () => {
  it('calls staff for the scanned table and says somebody is coming', async () => {
    renderCall([tableMock(TABLE), callMock(false)]);
    await press();
    expect(await screen.findByRole('status')).toHaveTextContent('A staff member is on the way.');
    expect(screen.getByTestId('venue-food-call-staff')).toHaveTextContent('You are at table T4');
  });

  it('says staff already know when a call is waiting', async () => {
    renderCall([tableMock(TABLE), callMock(true)]);
    await press();
    expect(await screen.findByRole('status')).toHaveTextContent('Staff already know.');
  });

  it.each([
    ['RATE_LIMITED', 'You have called a few times. Wait a minute, then try again.'],
    ['VENUE_STAFF_CALL_OFF', 'This table is not taking staff calls right now.'],
    ['NOT_FOUND', 'QR no longer works'],
    ['INTERNAL_SERVER_ERROR', 'The call did not go through. Try again.'],
  ])('words a %s refusal, logs it and lets the guest try again', async (code, message) => {
    renderCall([tableMock(TABLE), refusedMock(code), callMock(false)]);
    await press();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFood', 'callStaff', expect.objectContaining({ venueId: 'v1' }));
    await press();
    expect(await screen.findByRole('status')).toHaveTextContent('A staff member is on the way.');
  });

  it('treats an empty answer as a call that did not go through', async () => {
    renderCall([tableMock(TABLE), { request: { query: CALL_VENUE_STAFF, variables }, result: { data: null } }]);
    await press();
    expect(await screen.findByRole('alert')).toHaveTextContent('The call did not go through. Try again.');
  });

  it.each([
    ['a sticker that no longer works', null],
    ['another venue’s table', { ...TABLE, venue_id: 'v2' }],
    ['a table that takes no calls', { ...TABLE, can_call_staff: false }],
  ])('offers nothing for %s', async (_name, table) => {
    const { container } = renderCall([tableMock(table)]);
    await settle();
    expect(container).toBeEmptyDOMElement();
  });

  it('asks nothing when the link names no table', async () => {
    const { container } = renderCall([], '/venue/v1?table=T4');
    await settle();
    expect(container).toBeEmptyDOMElement();
    expect(logs.mWeb.warn).not.toHaveBeenCalled();
  });

  it('stays out of the menu’s way, and logs it, when the table cannot be read', async () => {
    const { container } = renderCall([{ request: { query: VENUE_TABLE_BY_QR, variables }, error: new Error('offline') }]);
    await waitFor(() => expect(logs.mWeb.warn).toHaveBeenCalledWith('venueFood', 'tableByQr', expect.objectContaining({ venueId: 'v1' })));
    expect(container).toBeEmptyDOMElement();
  });
});
