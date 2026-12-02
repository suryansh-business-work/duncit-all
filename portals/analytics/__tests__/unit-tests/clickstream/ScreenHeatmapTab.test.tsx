import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError } from '@duncit/dialogs';
import { downloadBlob } from '@duncit/utils';
import { CLICKSTREAM_HEATMAP, CLICKSTREAM_HEATMAP_LIST } from '../../../src/pages/clickstream/heatmaps/queries';
import ScreenHeatmapTab from '../../../src/pages/clickstream/heatmaps/ScreenHeatmapTab';
import { byTestId, click, queryTestId, waitUntil } from '../../dom';
import { copy, mountWith } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/utils')>()), downloadBlob: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifyError: vi.fn() }));

const list: MockedResponse = {
  request: { query: CLICKSTREAM_HEATMAP_LIST, variables: () => true },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      listClickstreamHeatmaps: {
        __typename: 'ClickstreamHeatmapList',
        heatmaps: [{ __typename: 'ClickstreamHeatmapSummary', screen: 'PodDetails', layout_key: 'v3|phone|portrait', touches: 812, platforms: ['android', 'ios'], last_date: '2026-12-01' }],
      },
    },
  },
};

const heatmap = (kind: string | null): MockedResponse => ({
  request: { query: CLICKSTREAM_HEATMAP, variables: (vars: Record<string, unknown>) => vars.screen === 'PodDetails' && (vars.kind ?? null) === kind },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      getClickstreamHeatmap: {
        __typename: 'ClickstreamHeatmap',
        screen: 'PodDetails',
        layout_key: 'v3|phone|portrait',
        source: 'ROLLUP',
        columns: 12,
        rows: 24,
        rows_per_screen: 24,
        total: kind === 'RAGE' ? 0 : 812,
        max: 40,
        cells: kind === 'RAGE' ? [] : [{ __typename: 'ClickstreamHeatmapCell', x: 3, y: 5, kind: 'TAP', count: 40 }],
        scroll: [{ __typename: 'ClickstreamScrollBand', band: 0, sessions: 300, reached_share: 1 }, { __typename: 'ClickstreamScrollBand', band: 1, sessions: 300, reached_share: 0.45 }],
        background: null,
      },
    },
  },
});

const toBlob = vi.fn(function toBlob(callback: BlobCallback) {
  callback(new Blob(['png'], { type: 'image/png' }));
});

beforeEach(() => {
  vi.mocked(downloadBlob).mockClear();
  vi.mocked(notifyError).mockClear();
  HTMLCanvasElement.prototype.toBlob = toBlob as unknown as HTMLCanvasElement['toBlob'];
});
afterEach(() => toBlob.mockClear());

const openHeatmap = async () => {
  await waitUntil(() => expect(document.querySelectorAll('[data-testid="table-row"]')).toHaveLength(1));
  await click(document.querySelector('[data-testid="table-row"]') as HTMLElement);
  await waitUntil(() => expect(queryTestId('clickstream-heatmap')).not.toBeNull());
};

describe('Screen heatmaps', () => {
  it('lists the screens with heatmaps and opens one with its grid and scroll depth', async () => {
    await mountWith(<ScreenHeatmapTab filter={{ days: 30 }} />, [list, heatmap(null)]);
    await openHeatmap();
    // Screen readers meet the canvas as one image, named on its wrapper.
    expect(byTestId('clickstream-heatmap-canvas').closest('[role="img"]')?.getAttribute('aria-label')).toBe(copy('analytics.clickstream.heatmaps.canvasLabel', { screen: 'PodDetails' }));
    // 12 columns over 360px is 30px a cell; 24 rows is 720px without a screenshot.
    expect(byTestId('clickstream-heatmap-canvas').getAttribute('height')).toBe('720');
    expect(byTestId('clickstream-scroll').textContent).toContain(copy('analytics.clickstream.heatmaps.band', { band: 2, share: '45%', sessions: '300' }));
    expect(byTestId('clickstream-heatmap').textContent).toContain(copy('analytics.clickstream.heatmaps.noBackground'));
  });

  it('downloads what the canvas shows as a PNG', async () => {
    await mountWith(<ScreenHeatmapTab filter={{ days: 30 }} />, [list, heatmap(null)]);
    await openHeatmap();
    await click(byTestId('clickstream-heatmap-export'));
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
    expect(vi.mocked(downloadBlob).mock.calls[0]?.[1]).toMatch(/^heatmap-PodDetails-.*\.png$/);
  });

  it('says so when the picture cannot be saved', async () => {
    HTMLCanvasElement.prototype.toBlob = function refuse() {
      throw new DOMException('Tainted canvases may not be exported.', 'SecurityError');
    } as unknown as HTMLCanvasElement['toBlob'];
    await mountWith(<ScreenHeatmapTab filter={{ days: 30 }} />, [list, heatmap(null)]);
    await openHeatmap();
    await click(byTestId('clickstream-heatmap-export'));
    expect(notifyError).toHaveBeenCalledWith(copy('analytics.clickstream.heatmaps.exportFailed'));
    expect(downloadBlob).not.toHaveBeenCalled();
  });
});
