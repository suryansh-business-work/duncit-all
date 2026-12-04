import { binOf, deviceClass, GRID_COLUMNS, HEATMAP_EVENTS, KIND_EVENTS, kindOf, layoutKey, MAX_SCREENS, rowsPerScreen } from '../../heatmap/clickstreamHeatmap.grid';

describe('binOf', () => {
  it('places the corners and the middle of the first screen', () => {
    expect(binOf(0, 0, 80)).toEqual({ bx: 0, by: 0 });
    expect(binOf(0.5, 0.5, 80)).toEqual({ bx: 20, by: 40 });
    expect(binOf(0.999, 0.999, 80)).toEqual({ bx: 39, by: 79 });
  });

  it('clamps the far edges into the last column and the last row of the tenth screen', () => {
    expect(binOf(1, MAX_SCREENS, 80)).toEqual({ bx: GRID_COLUMNS - 1, by: 80 * MAX_SCREENS - 1 });
    expect(binOf(1, MAX_SCREENS, 22)).toEqual({ bx: GRID_COLUMNS - 1, by: 22 * MAX_SCREENS - 1 });
  });

  it('uses the rows per screen it is given (landscape is shorter)', () => {
    expect(binOf(0.25, 1, 22)).toEqual({ bx: 10, by: 22 });
    expect(binOf(0.25, 2.5, 80)).toEqual({ bx: 10, by: 200 });
  });

  it.each([
    [-0.01, 0.5],
    [1.01, 0.5],
    [0.5, -0.01],
    [0.5, MAX_SCREENS + 0.01],
    ['0.5', 0.5],
    [0.5, null],
    [undefined, undefined],
  ])('answers null for a point off the grid (%p, %p)', (x, y) => {
    expect(binOf(x, y, 80)).toBeNull();
  });
});

describe('deviceClass / layoutKey / rowsPerScreen', () => {
  it.each([
    [null, 'unknown'],
    [undefined, 'unknown'],
    [0, 'unknown'],
    [599, 'phone'],
    [600, 'tablet'],
    [1023, 'tablet'],
    [1024, 'desktop'],
  ])('reads a %p px wide viewport as %s', (width, expected) => {
    expect(deviceClass(width)).toBe(expected);
  });

  it('builds the layout key from version, device class and orientation, with safe defaults', () => {
    expect(layoutKey(null)).toBe('v1|unknown|portrait');
    expect(layoutKey({ layout_version: 'v2', viewport_w: 390, orientation: 'landscape' })).toBe('v2|phone|landscape');
    expect(layoutKey({ layout_version: '', viewport_w: 800, orientation: 'sideways' })).toBe('v1|tablet|portrait');
    expect(layoutKey({ layout_version: 7, viewport_w: '1280' })).toBe('v1|unknown|portrait');
  });

  it('gives a landscape layout 22 rows per screen and every other layout 80', () => {
    expect(rowsPerScreen('v2|phone|landscape')).toBe(22);
    expect(rowsPerScreen('v1|phone|portrait')).toBe(80);
    expect(rowsPerScreen('landscape|phone|portrait')).toBe(80);
  });
});

describe('kindOf', () => {
  it.each([
    ['element_click', 'TAP'],
    ['element_tap', 'TAP'],
    ['rage_click', 'RAGE'],
    ['repeated_click', 'RAGE'],
    ['dead_click', 'DEAD'],
    ['element_swipe', 'GESTURE'],
    ['render_error', 'ERROR'],
    ['validation_failed', 'ERROR'],
  ])('draws %s on the %s heatmap', (name, kind) => {
    expect(kindOf(name)).toBe(kind);
  });

  it('draws nothing for an event without a heatmap', () => {
    expect(kindOf('screen_view')).toBeNull();
  });

  it('lists every heatmap event once, under exactly one kind', () => {
    expect(HEATMAP_EVENTS).toHaveLength(new Set(HEATMAP_EVENTS).size);
    expect(HEATMAP_EVENTS).toHaveLength(Object.values(KIND_EVENTS).reduce((sum, names) => sum + names.length, 0));
  });
});
