import { Schema, Types, model, type Document } from 'mongoose';
import { CLUB_WA_PROVIDERS, CLUB_WA_TRIGGERS, DEFAULT_BATCH_MINUTES, DEFAULT_FOLLOWER_UPDATE_EVERY, FOLLOWER_UPDATE_MODES, type FollowerUpdateMode, DEFAULT_MIN_INTERVAL_MINUTES, EVENT_STATUSES, type ClubWaEventStatus, type ClubWaProvider, type ClubWaTrigger } from './clubWa.constants';

/**
 * One club's WhatsApp automation. A group is always named by its JID and the
 * account that reaches it, never by its display name: names change and repeat.
 */
export interface ClubWaDestination {
  _id: Types.ObjectId;
  /** WaConnection.key of the linked number that posts here. */
  account_key: string;
  /** The number, as it was when the group was picked: a slot can hold another number after a logout. */
  account_phone: string;
  session_id: string;
  group_jid: string;
  community_jid: string;
  /** Shown to people only. */
  group_name: string;
  primary: boolean;
  enabled: boolean;
  batch_minutes: number;
  min_interval_minutes: number;
}

export interface IClubWaSettings extends Document {
  club_id: Types.ObjectId;
  enabled: boolean;
  /** The club's own emergency stop: nothing goes out while it is on, events are kept. */
  paused: boolean;
  group_provider: ClubWaProvider;
  individual_provider: ClubWaProvider;
  destinations: ClubWaDestination[];
  triggers: Record<ClubWaTrigger, boolean>;
  announcement_template: string;
  welcome_template: string;
  /** Followers hear of bookings: OFF, at every join, or every `follower_update_every` joins. */
  follower_update_mode: FollowerUpdateMode;
  follower_update_every: number;
  /** When the club last wrote to every follower (USER_CLUB_MESSAGE); once a day. */
  last_follower_message_at: Date | null;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const destinationSchema = new Schema<ClubWaDestination>({
  account_key: { type: String, required: true },
  account_phone: { type: String, default: '' },
  session_id: { type: String, required: true },
  group_jid: { type: String, required: true },
  community_jid: { type: String, default: '' },
  group_name: { type: String, default: '' },
  primary: { type: Boolean, default: false },
  enabled: { type: Boolean, default: true },
  batch_minutes: { type: Number, default: DEFAULT_BATCH_MINUTES },
  min_interval_minutes: { type: Number, default: DEFAULT_MIN_INTERVAL_MINUTES },
});

const triggerFields = Object.fromEntries(CLUB_WA_TRIGGERS.map((trigger) => [trigger, { type: Boolean, default: false }]));

const clubWaSettingsSchema = new Schema<IClubWaSettings>(
  {
    club_id: { type: Schema.Types.ObjectId, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    paused: { type: Boolean, default: false },
    group_provider: { type: String, enum: CLUB_WA_PROVIDERS, default: 'OPENWA' },
    individual_provider: { type: String, enum: CLUB_WA_PROVIDERS, default: 'AISENSY' },
    destinations: { type: [destinationSchema], default: [] },
    triggers: triggerFields,
    announcement_template: { type: String, default: '' },
    welcome_template: { type: String, default: '' },
    follower_update_mode: { type: String, enum: FOLLOWER_UPDATE_MODES, default: 'OFF' },
    follower_update_every: { type: Number, default: DEFAULT_FOLLOWER_UPDATE_EVERY },
    last_follower_message_at: { type: Date, default: null },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'club_wa_settings', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const ClubWaSettingsModel = model<IClubWaSettings>('ClubWaSettings', clubWaSettingsSchema);

/** The platform-wide stop for every club's automation. One row, key GLOBAL. */
export interface IClubWaGlobal extends Document {
  key: string;
  paused: boolean;
  reason: string;
  updated_by_id: string;
  updated_at: Date;
}

const clubWaGlobalSchema = new Schema<IClubWaGlobal>(
  {
    key: { type: String, required: true, unique: true },
    paused: { type: Boolean, default: false },
    reason: { type: String, default: '' },
    updated_by_id: { type: String, default: '' },
  },
  { collection: 'club_wa_global', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const ClubWaGlobalModel = model<IClubWaGlobal>('ClubWaGlobal', clubWaGlobalSchema);

/**
 * Something that happened, waiting to be told. `event_key` makes it once-only:
 * a webhook retried, a payment finalised twice or a server restarted mid-way
 * all land on the same row.
 */
export interface IClubWaEvent extends Document {
  event_key: string;
  club_id: Types.ObjectId;
  pod_id: Types.ObjectId | null;
  user_id: Types.ObjectId | null;
  trigger: ClubWaTrigger;
  status: ClubWaEventStatus;
  reason: string;
  /** The communication-log rows this event went out in, one per destination. */
  communication_ids: Types.ObjectId[];
  /** Destinations that already answered it: a club with two groups tells each once. */
  done_destinations: Types.ObjectId[];
  /** True once any destination really got it; the final status reads it. */
  sent_any: boolean;
  /** Failed sends so far; at MAX_ATTEMPTS it stops being retried. */
  attempts: number;
  processed_at: Date | null;
  created_at: Date;
}

const clubWaEventSchema = new Schema<IClubWaEvent>(
  {
    event_key: { type: String, required: true, unique: true },
    club_id: { type: Schema.Types.ObjectId, required: true },
    pod_id: { type: Schema.Types.ObjectId, default: null },
    user_id: { type: Schema.Types.ObjectId, default: null },
    trigger: { type: String, enum: CLUB_WA_TRIGGERS, required: true },
    status: { type: String, enum: EVENT_STATUSES, default: 'PENDING' },
    reason: { type: String, default: '' },
    communication_ids: { type: [Schema.Types.ObjectId], default: [] },
    done_destinations: { type: [Schema.Types.ObjectId], default: [] },
    sent_any: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 },
    processed_at: { type: Date, default: null },
  },
  { collection: 'club_wa_events', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

clubWaEventSchema.index({ status: 1, club_id: 1, created_at: 1 });
clubWaEventSchema.index({ club_id: 1, created_at: -1 });
// Done rows are history; the communication log keeps what was sent for longer.
clubWaEventSchema.index({ processed_at: 1 }, { expireAfterSeconds: 90 * 24 * 3600, partialFilterExpression: { processed_at: { $type: 'date' } } });

export const ClubWaEventModel = model<IClubWaEvent>('ClubWaEvent', clubWaEventSchema);

/**
 * When a destination last spoke and what it last said about each subject, so
 * the same list is never posted twice and one group is never flooded. The
 * claim makes dispatch to one group serial across every server instance.
 */
export interface IClubWaDestinationState extends Document {
  club_id: Types.ObjectId;
  destination_id: Types.ObjectId;
  last_sent_at: Date | null;
  /** Subject ("pod:<id>", "welcome") → hash of the last text sent about it. */
  last_hashes: Map<string, string>;
  claim_id: string;
  claimed_at: Date | null;
  last_error: string;
}

const clubWaDestinationStateSchema = new Schema<IClubWaDestinationState>(
  {
    club_id: { type: Schema.Types.ObjectId, required: true },
    destination_id: { type: Schema.Types.ObjectId, required: true },
    last_sent_at: { type: Date, default: null },
    last_hashes: { type: Map, of: String, default: {} },
    claim_id: { type: String, default: '' },
    claimed_at: { type: Date, default: null },
    last_error: { type: String, default: '' },
  },
  { collection: 'club_wa_destination_states', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

clubWaDestinationStateSchema.index({ club_id: 1, destination_id: 1 }, { unique: true });

export const ClubWaDestinationStateModel = model<IClubWaDestinationState>('ClubWaDestinationState', clubWaDestinationStateSchema);
