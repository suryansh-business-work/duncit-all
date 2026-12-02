import { Schema, model, type Document } from 'mongoose';

/**
 * Heatmap rollups (spec §5). Raw touches are kept 30 days (Heatmap Raw);
 * these precomputed cells are kept a year (Aggregated Heatmaps), so a heatmap
 * of last quarter is one indexed read, not a scan of millions of events.
 *
 * A cell is one square of a 40-column grid laid over the screen (rows run
 * down the whole page), for one day, platform, app version, screen and
 * LAYOUT: the layout key keeps a phone portrait screen apart from a tablet or
 * a landscape one and from a redesigned version of the same screen, so no
 * heatmap ever mixes layouts that do not line up.
 */

export const HEATMAP_KINDS = ['TAP', 'RAGE', 'DEAD', 'GESTURE', 'ERROR'] as const;
export type HeatmapKind = (typeof HEATMAP_KINDS)[number];

export interface IHeatmapCell extends Document {
  date: string;
  platform: string;
  app_version: string;
  screen: string;
  layout_key: string;
  kind: HeatmapKind;
  bx: number;
  by: number;
  count: number;
}

const cellSchema = new Schema<IHeatmapCell>(
  {
    date: { type: String, required: true },
    platform: { type: String, required: true },
    app_version: { type: String, default: '' },
    screen: { type: String, required: true },
    layout_key: { type: String, required: true },
    kind: { type: String, enum: HEATMAP_KINDS, required: true },
    bx: { type: Number, required: true, min: 0 },
    by: { type: Number, required: true, min: 0 },
    count: { type: Number, required: true, min: 0 },
  },
  { collection: 'clickstream_heatmap_cells', versionKey: false }
);

cellSchema.index({ screen: 1, layout_key: 1, date: 1 });
cellSchema.index({ date: 1 });

export const HeatmapCellModel = model<IHeatmapCell>('ClickstreamHeatmapCell', cellSchema);

/** How far down a screen sessions scrolled: sessions per 10% band of the deepest point reached. */
export interface IScrollDepthCell extends Document {
  date: string;
  platform: string;
  app_version: string;
  screen: string;
  layout_key: string;
  band: number;
  sessions: number;
}

const scrollSchema = new Schema<IScrollDepthCell>(
  {
    date: { type: String, required: true },
    platform: { type: String, required: true },
    app_version: { type: String, default: '' },
    screen: { type: String, required: true },
    layout_key: { type: String, required: true },
    band: { type: Number, required: true, min: 0, max: 100 },
    sessions: { type: Number, required: true, min: 0 },
  },
  { collection: 'clickstream_scroll_depth', versionKey: false }
);

scrollSchema.index({ screen: 1, layout_key: 1, date: 1 });
scrollSchema.index({ date: 1 });

export const ScrollDepthCellModel = model<IScrollDepthCell>('ClickstreamScrollDepthCell', scrollSchema);

/**
 * The picture under a heatmap: a reference screenshot of the screen in the
 * same layout, captured by the App & Web Simulator on staging with a test
 * account — never a member's screen.
 */
export interface IHeatmapBackground extends Document {
  screen: string;
  platform: string;
  layout_key: string;
  /** Private VPS path; read through a short-lived signed link. */
  file_path: string;
  width: number;
  height: number;
  source: 'SIMULATOR';
  captured_by_id: string;
  captured_at: Date;
}

const backgroundSchema = new Schema<IHeatmapBackground>(
  {
    screen: { type: String, required: true },
    platform: { type: String, required: true },
    layout_key: { type: String, required: true },
    file_path: { type: String, required: true },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    source: { type: String, enum: ['SIMULATOR'], default: 'SIMULATOR' },
    captured_by_id: { type: String, default: '' },
    captured_at: { type: Date, default: Date.now },
  },
  { collection: 'clickstream_heatmap_backgrounds', versionKey: false }
);

backgroundSchema.index({ screen: 1, platform: 1, layout_key: 1 }, { unique: true });

export const HeatmapBackgroundModel = model<IHeatmapBackground>('ClickstreamHeatmapBackground', backgroundSchema);
