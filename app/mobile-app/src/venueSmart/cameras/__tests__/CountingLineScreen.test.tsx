import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueCountingLineSide } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { CountingLineScreen } from '../CountingLineScreen';
import {
  SaveVenueSmartCameraDocument,
  SetVenueSmartCameraLineDocument,
  VenueSmartCameraDocument,
} from '../queries';
import { answerFrom, DOOR_CAMERA, DOOR_LINE } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockGoBack = jest.fn();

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
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: jest.fn(), goBack: mockGoBack, canGoBack: () => true }),
  useRoute: () => ({ params: { id: 'c1' } }),
}));

const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
/** Where "Inside" is written, down the board (the svg mock keeps it in a list). */
const insideY = (): number => [screen.getByTestId('venue-smart-line-inside').props.y].flat()[0];
const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y } });

/** Measures the 400 x 225 board, then drags across it. */
function drag(
  canvas: ReturnType<typeof screen.getByTestId>,
  from: [number, number],
  to: [number, number],
) {
  fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 400, height: 225 } } });
  fireEvent(canvas, 'responderGrant', at(...from));
  fireEvent(canvas, 'responderMove', at(...to));
  fireEvent(canvas, 'responderRelease', at(...to));
}

beforeEach(() => {
  mockRequest.mockReset();
  mockGoBack.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Counting line', () => {
  it('saves a line dragged across the doorway, in fractions of the picture, with the inside picked', async () => {
    const save = jest.fn(() => ({ setVenueCameraLine: { id: 'c1' } }));
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [SetVenueSmartCameraLineDocument, save],
    ]);
    renderWithProviders(<CountingLineScreen />);
    const canvas = await screen.findByTestId('venue-smart-line-canvas');
    // No picture yet: the board says so, and can still be drawn on.
    expect(canvas).toHaveTextContent(/Connecting$/);
    expect(screen.getByTestId('venue-smart-line-save')).toBeDisabled();
    expect(screen.queryByTestId('venue-smart-line-remove')).toBeNull();
    drag(canvas, [40, 112.5], [360, 112.5]);
    expect(screen.getByTestId('venue-smart-line-drawing')).toBeTruthy();
    expect(insideY()).toBeLessThan(112.5);
    fireEvent.press(screen.getByTestId('venue-smart-line-swap'));
    expect(insideY()).toBeGreaterThan(112.5);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-line-save')));
    expect(save).toHaveBeenCalledWith({
      id: 'c1',
      line: { x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, in_side: VenueCountingLineSide.Right },
    });
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('refuses a line too short to tell in from out', async () => {
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    renderWithProviders(<CountingLineScreen />);
    drag(await screen.findByTestId('venue-smart-line-canvas'), [200, 100], [205, 100]);
    expect(screen.getByTestId('venue-smart-line-short')).toHaveTextContent(
      'Draw a longer line across the doorway.',
    );
    expect(screen.queryByTestId('venue-smart-line-drawing')).toBeNull();
    expect(screen.getByTestId('venue-smart-line-save')).toBeDisabled();
    expect(screen.getByTestId('venue-smart-line-swap')).toBeDisabled();
  });

  it('ignores a drag that starts before the board is measured', async () => {
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    renderWithProviders(<CountingLineScreen />);
    const canvas = await screen.findByTestId('venue-smart-line-canvas');
    fireEvent(canvas, 'responderGrant', at(10, 10));
    fireEvent(canvas, 'responderRelease', at(300, 10));
    expect(screen.queryByTestId('venue-smart-line-drawing')).toBeNull();
    expect(screen.getByTestId('venue-smart-line-save')).toBeDisabled();
  });

  it('shows the saved line and can remove it', async () => {
    const save = jest.fn(() => ({ setVenueCameraLine: { id: 'c1' } }));
    serve([
      [
        VenueSmartCameraDocument,
        { venueCameraSource: { ...DOOR_CAMERA, counting_line: DOOR_LINE } },
      ],
      [SetVenueSmartCameraLineDocument, save],
    ]);
    renderWithProviders(<CountingLineScreen />);
    const canvas = await screen.findByTestId('venue-smart-line-canvas');
    fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 400, height: 225 } } });
    expect(insideY()).toBeGreaterThan(112.5);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-line-remove')));
    expect(save).toHaveBeenCalledWith({ id: 'c1', line: null });
  });

  it('stays and says why when the server refuses the line', async () => {
    serve([
      [
        VenueSmartCameraDocument,
        { venueCameraSource: { ...DOOR_CAMERA, counting_line: DOOR_LINE } },
      ],
      [SetVenueSmartCameraLineDocument, new Error('Draw it across the door')],
    ]);
    renderWithProviders(<CountingLineScreen />);
    const save = await screen.findByTestId('venue-smart-line-save');
    await act(async () => fireEvent.press(save));
    expect(screen.getByTestId('venue-smart-line-error')).toHaveTextContent(
      'Draw it across the door',
    );
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('says where to test the line once one is saved, and not before', async () => {
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    const view = renderWithProviders(<CountingLineScreen />);
    await screen.findByTestId('venue-smart-line-canvas');
    expect(screen.queryByTestId('venue-smart-line-test-where')).toBeNull();
    view.unmount();
    serve([
      [
        VenueSmartCameraDocument,
        { venueCameraSource: { ...DOOR_CAMERA, counting_line: DOOR_LINE } },
      ],
    ]);
    renderWithProviders(<CountingLineScreen />);
    expect(await screen.findByTestId('venue-smart-line-test-where')).toHaveTextContent(
      /Test the line/,
    );
  });

  it('makes a second camera the main one of its door', async () => {
    const spare = { ...DOOR_CAMERA, name: 'Side view', is_primary: false };
    const save = jest.fn(() => ({ saveVenueCameraSource: { ...spare, is_primary: true } }));
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: spare }],
      [SaveVenueSmartCameraDocument, save],
    ]);
    renderWithProviders(<CountingLineScreen />);
    const status = await screen.findByTestId('venue-smart-main-camera');
    expect(status).toHaveTextContent(/Front door/);
    const before = status.props.children;
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-make-main')));
    expect(save).toHaveBeenCalledWith({
      input: expect.objectContaining({ id: 'c1', name: 'Side view', is_primary: true }),
    });
    expect(screen.queryByTestId('venue-smart-make-main')).toBeNull();
    expect(screen.getByTestId('venue-smart-main-camera').props.children).not.toBe(before);
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('names a camera with no door by itself, and says why it was refused', async () => {
    serve([
      [
        VenueSmartCameraDocument,
        { venueCameraSource: { ...DOOR_CAMERA, name: 'Side view', area: '', is_primary: false } },
      ],
      [SaveVenueSmartCameraDocument, new Error('You cannot change this camera')],
    ]);
    renderWithProviders(<CountingLineScreen />);
    expect(await screen.findByTestId('venue-smart-main-camera')).toHaveTextContent(/Side view/);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-make-main')));
    expect(screen.getByTestId('venue-smart-main-camera-error')).toHaveTextContent(
      'You cannot change this camera',
    );
    expect(screen.getByTestId('venue-smart-make-main')).toBeTruthy();
  });

  it('offers Retry when the camera could not load', async () => {
    serve([[VenueSmartCameraDocument, new Error('Network request failed')]]);
    renderWithProviders(<CountingLineScreen />);
    expect(await screen.findByTestId('venue-smart-camera-line-retry')).toBeTruthy();
  });
});
