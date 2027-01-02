import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import {
  SetVenueSmartTableZonesDocument,
  VenueSmartCameraDocument,
  VenueSmartZoneTablesDocument,
} from '../queries';
import { TableZonesScreen } from '../TableZonesScreen';
import { ZoneEditor } from '../ZoneEditor';
import { answerFrom, featureOff, TABLE_CAMERA } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
let mockFocused = true;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [{ key: 'venue_smart_network_cameras', enabled: true }],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => mockFocused,
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: () => true,
  }),
  useRoute: () => ({ params: { id: 'c2' } }),
}));

const T1 = { id: 't1', label: 'T1' };
const T2 = { id: 't2', label: 'T2' };
const TABLES = { venueTables: { tables: [T1, T2] } };
const CAMERA = { venueCameraSource: TABLE_CAMERA };
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y } });

beforeEach(() => {
  mockRequest.mockReset();
  mockGoBack.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Table zones', () => {
  it('boxes a second table, keeps the first one’s waiting times and saves both', async () => {
    const save = jest.fn(() => ({ setVenueTableZones: { id: 'c2' } }));
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, TABLES],
      [SetVenueSmartTableZonesDocument, save],
    ]);
    renderWithProviders(<TableZonesScreen />);
    const canvas = await screen.findByTestId('venue-smart-zone-canvas');
    expect(screen.getByText('Drag again to redraw the box around T1.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-zone-table-t2'));
    expect(screen.getByText('Drag a box around T2 on the picture.')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-zone-remove')).toBeNull();
    fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 400, height: 200 } } });
    expect(screen.getByTestId('venue-smart-zone-t1')).toBeTruthy();
    fireEvent(canvas, 'responderGrant', at(240, 120));
    fireEvent(canvas, 'responderMove', at(320, 180));
    expect(screen.getByTestId('venue-smart-zone-t2')).toBeTruthy();
    fireEvent(canvas, 'responderRelease', at(360, 180));
    // The button leads with its bin icon's glyph.
    expect(screen.getByTestId('venue-smart-zone-remove')).toHaveTextContent(
      'Remove the box around T2',
      { exact: false },
    );
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-zones-save')));
    expect(save).toHaveBeenCalledWith({
      id: 'c2',
      zones: [
        {
          table_id: 't1',
          polygon: TABLE_CAMERA.table_zones[0]?.polygon,
          occupied_after_sec: 45,
          vacant_after_sec: 200,
        },
        {
          table_id: 't2',
          polygon: [
            { x: 0.6, y: 0.6 },
            { x: 0.9, y: 0.6 },
            { x: 0.9, y: 0.9 },
            { x: 0.6, y: 0.9 },
          ],
          occupied_after_sec: undefined,
          vacant_after_sec: undefined,
        },
      ],
    });
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('refuses a box too small to be a table, and removes a box', async () => {
    const save = jest.fn(() => ({ setVenueTableZones: { id: 'c2' } }));
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, TABLES],
      [SetVenueSmartTableZonesDocument, save],
    ]);
    renderWithProviders(<TableZonesScreen />);
    const canvas = await screen.findByTestId('venue-smart-zone-canvas');
    fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 400, height: 200 } } });
    fireEvent(canvas, 'responderGrant', at(100, 100));
    fireEvent(canvas, 'responderRelease', at(104, 150));
    expect(screen.getByTestId('venue-smart-zone-small')).toHaveTextContent(
      'Draw a bigger box around the table.',
    );
    fireEvent.press(screen.getByTestId('venue-smart-zone-remove'));
    expect(screen.queryByTestId('venue-smart-zone-t1')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-zones-save')));
    expect(save).toHaveBeenCalledWith({ id: 'c2', zones: [] });
  });

  it('saves how long a table waits, and holds Save while a time is out of range', async () => {
    const save = jest.fn(() => ({ setVenueTableZones: { id: 'c2' } }));
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, TABLES],
      [SetVenueSmartTableZonesDocument, save],
    ]);
    renderWithProviders(<TableZonesScreen />);
    // Out of the way until asked for: most venues keep the usual times.
    expect(await screen.findByTestId('venue-smart-zones-save')).toBeTruthy();
    expect(screen.queryByTestId('field-occupied_after_sec')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-smart-zone-waits'));
    const occupied = screen.getByTestId('field-occupied_after_sec');
    expect(occupied.props.value).toBe('45');
    expect(screen.getByTestId('field-vacant_after_sec').props.value).toBe('200');

    await act(async () => fireEvent.changeText(occupied, '4'));
    expect(screen.getByText('Use 5 to 600 seconds')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-zones-save')).toBeDisabled();
    await act(async () => fireEvent.changeText(occupied, '20'));
    expect(screen.getByTestId('venue-smart-zones-save')).not.toBeDisabled();
    await act(async () =>
      fireEvent.changeText(screen.getByTestId('field-vacant_after_sec'), '1800'),
    );
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-zones-save')));
    expect(save).toHaveBeenCalledWith({
      id: 'c2',
      zones: [
        {
          table_id: 't1',
          polygon: TABLE_CAMERA.table_zones[0]?.polygon,
          occupied_after_sec: 20,
          vacant_after_sec: 1800,
        },
      ],
    });
  });

  it.each([
    ['another table is picked', 'venue-smart-zone-table-t2'],
    ['the box is removed', 'venue-smart-zone-remove'],
  ])('drops a wrong time when %s', async (_, button) => {
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, TABLES],
    ]);
    renderWithProviders(<TableZonesScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-zone-waits'));
    const occupied = screen.getByTestId('field-occupied_after_sec');
    await act(async () => fireEvent.changeText(occupied, ''));
    expect(screen.getByTestId('venue-smart-zones-save')).toBeDisabled();
    fireEvent.press(screen.getByTestId(button));
    expect(screen.queryByTestId('field-occupied_after_sec')).toBeNull();
    expect(screen.getByTestId('venue-smart-zones-save')).not.toBeDisabled();
  });

  it('stays and says why when the zones are refused', async () => {
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, TABLES],
      [SetVenueSmartTableZonesDocument, new Error('That table is not at this venue')],
    ]);
    renderWithProviders(<TableZonesScreen />);
    const save = await screen.findByTestId('venue-smart-zones-save');
    await act(async () => fireEvent.press(save));
    expect(screen.getByTestId('venue-smart-zones-error')).toHaveTextContent(
      'That table is not at this venue',
    );
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('asks for tables first when the venue has none, and opens on them after they are added', async () => {
    let tables: unknown[] = [];
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, () => ({ venueTables: { tables } })],
    ]);
    const view = renderWithProviders(<TableZonesScreen />);
    expect(await screen.findByText('Add your tables first')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-zones-add-tables'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartFloor');
    mockFocused = false;
    view.rerender(<TableZonesScreen />);
    tables = [T1, T2];
    mockFocused = true;
    view.rerender(<TableZonesScreen />);
    expect(await screen.findByTestId('venue-smart-zone-canvas')).toBeTruthy();
  });

  it('says tables are switched off when the server says so', async () => {
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, featureOff()],
    ]);
    renderWithProviders(<TableZonesScreen />);
    expect(await screen.findByTestId('venue-smart-zones-tables-off')).toBeTruthy();
  });

  it('offers Retry for the tables and for the camera', async () => {
    serve([
      [VenueSmartCameraDocument, CAMERA],
      [VenueSmartZoneTablesDocument, new Error('Network request failed')],
    ]);
    const view = renderWithProviders(<TableZonesScreen />);
    expect(await screen.findByTestId('venue-smart-zones-tables-retry')).toBeTruthy();
    view.unmount();
    serve([
      [VenueSmartCameraDocument, new Error('Network request failed')],
      [VenueSmartZoneTablesDocument, TABLES],
    ]);
    renderWithProviders(<TableZonesScreen />);
    expect(await screen.findByTestId('venue-smart-zones-camera-retry')).toBeTruthy();
  });

  it('falls back to the first table when the picked one is gone', () => {
    const onDone = jest.fn();
    const view = renderWithProviders(
      <ZoneEditor camera={TABLE_CAMERA} first={T1} tables={[T1, T2]} onDone={onDone} />,
    );
    fireEvent.press(screen.getByTestId('venue-smart-zone-table-t2'));
    expect(screen.getByTestId('venue-smart-zone-table-t2').props['aria-checked']).toBe(true);
    view.rerender(<ZoneEditor camera={TABLE_CAMERA} first={T1} tables={[T1]} onDone={onDone} />);
    expect(screen.getByTestId('venue-smart-zone-table-t1').props['aria-checked']).toBe(true);
    expect(screen.getByText('Drag again to redraw the box around T1.')).toBeTruthy();
  });
});
