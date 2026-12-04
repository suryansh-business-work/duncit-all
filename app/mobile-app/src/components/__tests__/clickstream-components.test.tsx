import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';

import { ClickstreamRoot, TrackedView, podExposure } from '@/components/clickstream';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FormTextField } from '@/components/FormTextField';
import { scrollMicro, useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import {
  clickstreamFeature,
  registerTrackedView,
  reportRenderError,
  rootTouchHandlers,
  scheduleExposureMeasure,
  setRecordingRoot,
  trackFormField,
  trackProductEvent,
  unregisterTrackedView,
} from '@/services/product-analytics';
import { renderWithProviders } from '@/utils/test-utils';

/** The clickstream's UI hooks: each hands the shared service exactly what it needs, never a value. */

beforeEach(() => jest.clearAllMocks());

describe('ClickstreamRoot', () => {
  it('observes touches without taking them, and is the view a recording captures', () => {
    const { unmount } = render(
      <ClickstreamRoot>
        <Text>child</Text>
      </ClickstreamRoot>,
    );
    const root = screen.getByTestId('clickstream-root');
    expect(setRecordingRoot).toHaveBeenCalledWith(expect.anything());
    fireEvent(root, 'touchStart', { nativeEvent: { pageX: 1, pageY: 2 } });
    fireEvent(root, 'touchEnd', { nativeEvent: { pageX: 1, pageY: 2 } });
    fireEvent(root, 'touchCancel');
    expect(rootTouchHandlers.onTouchStart).toHaveBeenCalled();
    expect(rootTouchHandlers.onTouchEnd).toHaveBeenCalled();
    expect(rootTouchHandlers.onTouchCancel).toHaveBeenCalled();
    expect(screen.getByText('child')).toBeOnTheScreen();
    unmount();
    expect(setRecordingRoot).toHaveBeenLastCalledWith(null);
  });
});

describe('TrackedView', () => {
  it('registers a pod with its entity and business events, measures on layout, and unregisters on unmount', () => {
    const { unmount } = render(
      <TrackedView {...podExposure('home-nearby', 'p1', 2)}>
        <Text>pod</Text>
      </TrackedView>,
    );
    expect(registerTrackedView).toHaveBeenCalledWith('home-nearby-pod-p1', {
      node: expect.anything(),
      entity: { entity_type: 'pod', entity_id: 'p1', list_position: 2 },
      presentedEvent: 'pod_presented',
      viewedEvent: 'pod_viewed',
    });
    fireEvent(screen.getByTestId('tracked-home-nearby-pod-p1'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 10, height: 10 } },
    });
    expect(scheduleExposureMeasure).toHaveBeenCalled();
    unmount();
    expect(unregisterTrackedView).toHaveBeenCalledWith('home-nearby-pod-p1');
  });

  it('sends only the entity fields it was given', () => {
    render(
      <TrackedView trackId="banner">
        <Text>banner</Text>
      </TrackedView>,
    );
    expect(registerTrackedView).toHaveBeenCalledWith(
      'banner',
      expect.objectContaining({ entity: {} }),
    );
  });
});

describe('useClickstreamScroll', () => {
  const scroll = (y: number, x = 0) => ({
    nativeEvent: {
      contentOffset: { x, y },
      layoutMeasurement: { width: 400, height: 800 },
      contentSize: { width: 1_200, height: 2_400 },
    },
  });

  it('re-measures exposure at most every 120 ms, and tracks nothing while the Scroll switch is off', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    const { result } = renderHook(() => useClickstreamScroll('home-feed'));
    act(() => result.current(scroll(100) as never));
    act(() => result.current(scroll(200) as never));
    expect(scheduleExposureMeasure).toHaveBeenCalledTimes(1);
    expect(trackProductEvent).not.toHaveBeenCalled();
    now.mockRestore();
  });

  it('sends scroll_started and scroll_ended for a container while the Scroll switch is on', () => {
    jest.useFakeTimers();
    jest.mocked(clickstreamFeature).mockReturnValue(true);
    const { result, unmount } = renderHook(() => useClickstreamScroll('home-feed'));
    act(() => result.current(scroll(400) as never));
    expect(trackProductEvent).toHaveBeenCalledWith('scroll_started', {
      micro: {
        scroll_container: 'home-feed',
        scroll_y: 0,
        scroll_depth: 0,
        max_scroll_depth: 0,
        scroll_direction: 'down',
      },
      properties: undefined,
    });
    act(() => jest.advanceTimersByTime(300));
    expect(trackProductEvent).toHaveBeenCalledWith(
      'scroll_ended',
      expect.objectContaining({ micro: expect.objectContaining({ scroll_depth: 50 }) }),
    );
    unmount();
    jest.mocked(clickstreamFeature).mockReturnValue(false);
    jest.useRealTimers();
  });

  it('reads a sideways rail by its x offset and names its direction left or right', () => {
    jest.useFakeTimers();
    jest.mocked(clickstreamFeature).mockReturnValue(true);
    const { result } = renderHook(() => useClickstreamScroll('home-featured-pods', true));
    act(() => result.current(scroll(0, 400) as never));
    expect(trackProductEvent).toHaveBeenCalledWith(
      'scroll_started',
      expect.objectContaining({ micro: expect.objectContaining({ scroll_direction: 'right' }) }),
    );
    jest.mocked(clickstreamFeature).mockReturnValue(false);
    jest.useRealTimers();
  });

  it('keeps only the fields the server takes', () => {
    const base = {
      name: 'section_reached' as const,
      container: 'c',
      scroll_y: 1,
      scroll_depth: 2,
      max_scroll_depth: 3,
    };
    expect(scrollMicro({ ...base, scroll_velocity: null, scroll_direction: null }, false)).toEqual({
      scroll_container: 'c',
      scroll_y: 1,
      scroll_depth: 2,
      max_scroll_depth: 3,
    });
    expect(
      scrollMicro({ ...base, scroll_velocity: 12, scroll_direction: 'up' }, true),
    ).toMatchObject({ scroll_velocity: 12, scroll_direction: 'left' });
  });
});

describe('form metadata from the shared text field', () => {
  function Form() {
    const { control, setError } = useForm<{ email: string }>({ defaultValues: { email: '' } });
    return (
      <>
        <FormTextField control={control} name="email" label="Email" />
        <Text role="button" onPress={() => setError('email', { message: 'Enter a valid email' })}>
          invalidate
        </Text>
      </>
    );
  }

  it('reports focus, blur with whether it was filled, and a failed validation — by the field’s name only', async () => {
    renderWithProviders(<Form />);
    const input = await screen.findByTestId('field-email');
    fireEvent(input, 'focus');
    expect(trackFormField).toHaveBeenCalledWith('focus', 'email');
    fireEvent.changeText(input, 'ravi@duncit.com');
    fireEvent(input, 'blur');
    expect(trackFormField).toHaveBeenCalledWith('blur', 'email', true);
    await act(async () => fireEvent.press(screen.getByText('invalidate')));
    expect(trackFormField).toHaveBeenCalledWith('invalid', 'email');
    expect(JSON.stringify(jest.mocked(trackFormField).mock.calls)).not.toContain('ravi');
  });
});

describe('render errors', () => {
  function Crash(): never {
    throw new TypeError('Cannot read balance');
  }

  it('a screen boundary reports render_error; the root boundary does not', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    renderWithProviders(
      <ErrorBoundary route="PodDetails">
        <Crash />
      </ErrorBoundary>,
    );
    expect(reportRenderError).toHaveBeenCalledWith(expect.any(TypeError));
    jest.mocked(reportRenderError).mockClear();
    renderWithProviders(
      <ErrorBoundary scope="root">
        <Crash />
      </ErrorBoundary>,
    );
    expect(reportRenderError).not.toHaveBeenCalled();
  });
});
