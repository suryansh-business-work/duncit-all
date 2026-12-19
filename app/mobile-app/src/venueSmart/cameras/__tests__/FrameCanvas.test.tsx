import { fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueCameraKind } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { appInFront, JPEG_URI, openSocket } from '../../live/__fixtures__/liveSocket';
import { FrameCanvas } from '../FrameCanvas';

jest.mock('socket.io-client', () => jest.requireActual('../../live/__fixtures__/liveSocket'));
jest.mock('@/services/auth-token', () => ({ getAuthToken: async () => 'owner-token' }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));

const onDraw = jest.fn();
const show = (kind: VenueCameraKind) =>
  renderWithProviders(
    <FrameCanvas testID="board" camera={{ id: 'c1', kind }} label="Draw here" onDraw={onDraw}>
      {() => null}
    </FrameCanvas>,
  );
const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y } });

beforeEach(() => {
  appInFront();
  onDraw.mockReset();
  jest.spyOn(logs.mobileApp, 'info').mockImplementation(() => undefined);
});

describe('The board to draw on', () => {
  it('shows the camera’s live picture in its own shape, and is drawn on in fractions of it', async () => {
    show(VenueCameraKind.Phone);
    const board = screen.getByLabelText('Draw here');
    expect(board).toHaveStyle({ aspectRatio: 0.75 });
    expect(board).toHaveTextContent(/Connecting$/);
    const socket = await openSocket();
    socket.watching('c1');
    expect(board).toHaveTextContent(/Getting the picture$/);
    socket.picture('c1');
    const picture = screen.getByTestId('venue-smart-live-picture');
    expect(picture.props.source).toEqual({ uri: JPEG_URI });
    expect(screen.queryByText('Getting the picture')).toBeNull();
    fireEvent(picture, 'load', { source: { width: 400, height: 500 } });
    expect(board).toHaveStyle({ aspectRatio: 0.8 });
    fireEvent(board, 'layout', { nativeEvent: { layout: { width: 400, height: 500 } } });
    fireEvent(board, 'responderGrant', at(100, 100));
    fireEvent(board, 'responderRelease', at(200, 250));
    expect(onDraw).toHaveBeenLastCalledWith({ x: 0.25, y: 0.2 }, { x: 0.5, y: 0.5 }, true);
  });

  it('is wide for a CCTV camera before its first picture, and says why there is none', async () => {
    show(VenueCameraKind.NvrChannel);
    const board = screen.getByTestId('board');
    expect(board).toHaveStyle({ aspectRatio: 16 / 9 });
    const socket = await openSocket();
    socket.watching('c1', { online: false });
    expect(board).toHaveTextContent(/The camera is not running\. Open Venue Studio/);
  });
});
