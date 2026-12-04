import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';

import { ClickstreamRoot, TrackedView } from '@/components/clickstream';
import { DuncitButton } from '@/components/DuncitButton';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { TextField } from '@/components/TextField';
import { scrollMicro, useClickstreamScroll } from '@/hooks/useClickstreamScroll';
import {
  clickstreamFeature,
  registerTrackedView,
  reportRenderError,
  rootTouchHandlers,
  scheduleExposureMeasure,
  setRecordingRoot,
  trackFormField,
  trackPress,
  trackProductEvent,
  unregisterTrackedView,
} from '@/services/product-analytics';
import { renderWithTheme } from '@/test-utils';

/** The CRM app's usage-analytics hooks in its UI: each hands the service what it needs, never a value. */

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
    unmount();
    expect(setRecordingRoot).toHaveBeenLastCalledWith(null);
  });
});

describe('TrackedView', () => {
  it('registers a lead card with its kind, id and place in the list, and unregisters it on unmount', () => {
    const { unmount } = render(
      <TrackedView trackId="lead-v1" entityType="VENUE_LEAD" entityId="v1" listPosition={0}>
        <Text>lead</Text>
      </TrackedView>,
    );
    expect(registerTrackedView).toHaveBeenCalledWith('lead-v1', {
      node: expect.anything(),
      entity: { entity_type: 'VENUE_LEAD', entity_id: 'v1', list_position: 0 },
      presentedEvent: undefined,
      viewedEvent: undefined,
    });
    fireEvent(screen.getByTestId('tracked-lead-v1'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 1, height: 1 } },
    });
    expect(scheduleExposureMeasure).toHaveBeenCalled();
    unmount();
    expect(unregisterTrackedView).toHaveBeenCalledWith('lead-v1');
  });
});

describe('useClickstreamScroll', () => {
  const scroll = (y: number) => ({
    nativeEvent: {
      contentOffset: { x: 0, y },
      layoutMeasurement: { width: 400, height: 800 },
      contentSize: { width: 400, height: 1_600 },
    },
  });

  it('re-measures exposure at most every 120 ms and tracks scrolling only while its switch is on', () => {
    jest.useFakeTimers();
    const { result } = renderHook(() => useClickstreamScroll('lead-list'));
    act(() => result.current(scroll(100) as never));
    act(() => result.current(scroll(150) as never));
    expect(scheduleExposureMeasure).toHaveBeenCalledTimes(1);
    expect(trackProductEvent).not.toHaveBeenCalled();
    jest.mocked(clickstreamFeature).mockReturnValue(true);
    act(() => jest.advanceTimersByTime(200));
    act(() => result.current(scroll(400) as never));
    expect(trackProductEvent).toHaveBeenCalledWith(
      'scroll_started',
      expect.objectContaining({
        micro: expect.objectContaining({ scroll_container: 'lead-list' }),
      }),
    );
    act(() => jest.advanceTimersByTime(300));
    expect(trackProductEvent).toHaveBeenCalledWith(
      'scroll_ended',
      expect.objectContaining({ micro: expect.objectContaining({ scroll_depth: 75 }) }),
    );
    jest.mocked(clickstreamFeature).mockReturnValue(false);
    jest.useRealTimers();
  });

  it('keeps only the fields the server takes', () => {
    const base = {
      name: 'scroll_ended' as const,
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
      scrollMicro({ ...base, scroll_velocity: 5, scroll_direction: 'down' }, true),
    ).toMatchObject({ scroll_direction: 'right' });
  });
});

describe('shared controls', () => {
  it('a button press is a click named by its test id and label', () => {
    const onPress = jest.fn();
    renderWithTheme(<DuncitButton label="Save lead" onPress={onPress} testID="lead-save" />);
    fireEvent.press(screen.getByTestId('lead-save'));
    expect(trackPress).toHaveBeenCalledWith({ id: 'lead-save', name: 'Save lead', type: 'button' });
    expect(onPress).toHaveBeenCalled();
  });

  function Form() {
    const { control, setError } = useForm<{ city: string }>({ defaultValues: { city: '' } });
    return (
      <>
        <TextField control={control} name="city" label="City" testID="field-city" />
        <Text role="button" onPress={() => setError('city', { message: 'Enter a city' })}>
          invalidate
        </Text>
      </>
    );
  }

  it('a text field reports focus, blur with whether it was filled, and a failed validation — never its value', async () => {
    renderWithTheme(<Form />);
    const input = await screen.findByTestId('field-city');
    fireEvent(input, 'focus');
    expect(trackFormField).toHaveBeenCalledWith('focus', 'city');
    fireEvent.changeText(input, 'Lucknow');
    fireEvent(input, 'blur');
    expect(trackFormField).toHaveBeenCalledWith('blur', 'city', true);
    await act(async () => fireEvent.press(screen.getByText('invalidate')));
    expect(trackFormField).toHaveBeenCalledWith('invalid', 'city');
    expect(JSON.stringify(jest.mocked(trackFormField).mock.calls)).not.toContain('Lucknow');
  });

  it('a screen that fails to render reports render_error; the app-wide boundary does not', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    function Crash(): never {
      throw new TypeError('Cannot read lead');
    }
    renderWithTheme(
      <ErrorBoundary route="LeadDetail">
        <Crash />
      </ErrorBoundary>,
    );
    expect(reportRenderError).toHaveBeenCalledWith(expect.any(TypeError));
    jest.mocked(reportRenderError).mockClear();
    renderWithTheme(
      <ErrorBoundary scope="root" route="App">
        <Crash />
      </ErrorBoundary>,
    );
    expect(reportRenderError).not.toHaveBeenCalled();
  });
});
