import { Schema, model, type Document, type Types } from 'mongoose';

/**
 * Doorway counts. A device sends its counts in batches it names; the batch row
 * makes a replayed offline batch count once. Counts are kept per source and
 * hour; a stream gap marks hours whose counts may be short.
 */

export interface IVenueFootfallBatch extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  source_id: Types.ObjectId;
  batch_id: string;
  device_id: Types.ObjectId;
  hours: { hour: Date; in: number; out: number }[];
  /** The hours already added to the hourly counts — a retry adds only the rest. */
  applied_hours: Date[];
  in: number;
  out: number;
  received_at: Date;
}

const batchSchema = new Schema<IVenueFootfallBatch>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    source_id: { type: Schema.Types.ObjectId, ref: 'VenueCameraSource', required: true },
    batch_id: { type: String, required: true },
    device_id: { type: Schema.Types.ObjectId, ref: 'VenueDevice', required: true },
    hours: { type: [new Schema({ hour: Date, in: Number, out: Number }, { _id: false })], default: [] },
    applied_hours: { type: [Date], default: [] },
    in: { type: Number, default: 0 },
    out: { type: Number, default: 0 },
    received_at: { type: Date, default: () => new Date() },
  },
  { collection: 'venue_footfall_batches', versionKey: false }
);

batchSchema.index({ source_id: 1, batch_id: 1 }, { unique: true, name: 'venue_footfall_batch_once' });
// Batch receipts only serve replays; a quarter later they go.
batchSchema.index({ received_at: 1 }, { expireAfterSeconds: 92 * 24 * 60 * 60, name: 'venue_footfall_batch_ttl' });

export const VenueFootfallBatchModel = model<IVenueFootfallBatch>('VenueFootfallBatch', batchSchema);

export interface IVenueFootfallHour extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  source_id: Types.ObjectId;
  /** The start of the 15-minute slot the counts fall in, UTC (the field keeps its first name). */
  hour: Date;
  in: number;
  out: number;
}

const hourSchema = new Schema<IVenueFootfallHour>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    source_id: { type: Schema.Types.ObjectId, ref: 'VenueCameraSource', required: true },
    hour: { type: Date, required: true },
    in: { type: Number, default: 0 },
    out: { type: Number, default: 0 },
  },
  { collection: 'venue_footfall_hours', versionKey: false }
);

hourSchema.index({ source_id: 1, hour: 1 }, { unique: true, name: 'venue_footfall_hour_once' });
// The footfall read: a venue's hours in a range.
hourSchema.index({ venue_id: 1, hour: 1 }, { name: 'venue_footfall_range' });

export const VenueFootfallHourModel = model<IVenueFootfallHour>('VenueFootfallHour', hourSchema);

export interface IVenueStreamGap extends Document<Types.ObjectId> {
  venue_id: Types.ObjectId;
  source_id: Types.ObjectId;
  from: Date;
  to: Date;
  device_id: Types.ObjectId;
}

const gapSchema = new Schema<IVenueStreamGap>(
  {
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    source_id: { type: Schema.Types.ObjectId, ref: 'VenueCameraSource', required: true },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    device_id: { type: Schema.Types.ObjectId, ref: 'VenueDevice', required: true },
  },
  { collection: 'venue_stream_gaps', versionKey: false }
);

// A gap reported twice (a retry) is one row: same source, same start.
gapSchema.index({ source_id: 1, from: 1 }, { unique: true, name: 'venue_stream_gap_once' });
gapSchema.index({ venue_id: 1, from: 1 }, { name: 'venue_stream_gap_range' });

export const VenueStreamGapModel = model<IVenueStreamGap>('VenueStreamGap', gapSchema);
