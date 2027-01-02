import { act, renderHook } from '@testing-library/react-native';

import { FAB_SPACE, useFabClearance } from '@/components/profile/useFabClearance';

const layout = (y: number, height: number) =>
  ({ nativeEvent: { layout: { x: 0, y, width: 390, height } } }) as never;
const scroll = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } }) as never;

describe('useFabClearance', () => {
  it('stays put until the screen has been measured', () => {
    const { result } = renderHook(() => useFabClearance());
    act(() => result.current.onPanel(layout(560, 300)));
    expect(result.current.shift).toBe(0);
  });

  it('pushes the button down while the tabs sit inside its band, and no further', () => {
    const { result } = renderHook(() => useFabClearance());
    act(() => result.current.onViewport(layout(0, 600)));

    act(() => result.current.onPanel(layout(600 - FAB_SPACE + 30, 300)));
    expect(result.current.shift).toBe(30);

    act(() => result.current.onScroll(scroll(100)));
    expect(result.current.shift).toBe(0);

    act(() => result.current.onScroll(scroll(0)));
    act(() => result.current.onPanel(layout(900, 300)));
    expect(result.current.shift).toBe(FAB_SPACE);
  });
});
