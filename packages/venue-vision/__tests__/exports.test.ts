import { describe, expect, it } from 'vitest';
import * as venueVision from '../src/index';

/**
 * The barrel is what Metro and Vite load. A missing or renamed export there is
 * otherwise only found by the app failing to start a camera.
 */
describe('public API', () => {
  const functions = [
    'ackBatch',
    'anchorOf',
    'clamp01',
    'createCountsState',
    'createLineState',
    'createPipelineState',
    'createTrackerState',
    'createZonesState',
    'decodeDetections',
    'flipLine',
    'fnv1a',
    'hungarian',
    'iou',
    'kalmanInitiate',
    'kalmanPredict',
    'kalmanUpdate',
    'linearAssignment',
    'lineWithInsidePoint',
    'nonMaxSuppression',
    'pauseCounting',
    'pausePipeline',
    'pointInPolygon',
    'processFrame',
    'recordEvents',
    'recordFrame',
    'resetTracker',
    'resumeCounting',
    'resumePipeline',
    'sealBatch',
    'shouldProcessFrame',
    'shouldSealBatch',
    'sideOfLine',
    'stepLine',
    'stepTracker',
    'stepZones',
    'streamHealth',
    'suggestFps',
    'trackBox',
    'trackerConfigForFps',
    'trackerConfigForSensitivity',
  ] as const;

  it.each(functions)('exports %s as a function', (name) => {
    expect(typeof venueVision[name]).toBe('function');
  });

  it('exports the default configs the pipeline is assembled from', () => {
    expect(venueVision.DEFAULT_PIPELINE_CONFIG).toEqual({
      detection: venueVision.DEFAULT_DECODE_CONFIG,
      tracker: venueVision.DEFAULT_TRACKER_CONFIG,
      line: null,
      lineCrossing: venueVision.DEFAULT_LINE_CROSSING_CONFIG,
      zones: [],
      zone: venueVision.DEFAULT_ZONE_CONFIG,
      counts: venueVision.DEFAULT_COUNTS_CONFIG,
    });
    expect(venueVision.VISION_FPS_LEVELS).toEqual([5, 10, 15]);
    expect(venueVision.MIN_ENTRY_FPS).toBe(10);
  });
});
