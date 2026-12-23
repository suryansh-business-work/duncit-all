import { Schema, model, type Types } from 'mongoose';
import {
  DEFAULT_SETTINGS,
  MAILBOX_KINDS,
  MAILBOX_STATUSES,
  MESSAGE_KINDS,
  MESSAGE_STATUSES,
  PLACEMENTS,
  type MailboxKind,
  type MailboxStatus,
  type MessageKind,
  type MessageStatus,
  type Placement,
} from './warmup.constants';

/**
 * One address in the warm-up pool. A GMAIL mailbox is a company Google
 * Workspace user connected with "Connect with Google": it sends warm-up mail
 * and receives, opens, rescues and answers the pool's. An SMTP mailbox is a
 * Tech portal email sender (Duncit's own SMTP): it only sends, so the domain
 * it sends from builds a reputation with the pool's Gmail inboxes.
 *
 * The refresh token is sealed at rest (AES-256-GCM, social.tokens) and never
 * selected unless a token is being refreshed.
 */
export interface IWarmupMailbox {
  _id: Types.ObjectId;
  email: string;
  kind: MailboxKind;
  google_sub: string;
  refresh_token: string;
  scopes: string[];
  /** For SMTP: the Tech portal EMAIL entry it sends through. */
  provider_id: string;
  /** Warm-up on or off for this address. */
  enabled: boolean;
  status: MailboxStatus;
  /** When warm-up was last switched on; the ramp counts days from here. */
  started_at: Date | null;
  /** Per-mailbox caps; null = the settings record's. */
  max_per_day: number | null;
  reply_rate: number | null;
  health: number | null;
  last_error: string;
  last_error_at: Date | null;
  connected_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

const mailboxSchema = new Schema<IWarmupMailbox>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    kind: { type: String, enum: MAILBOX_KINDS, required: true },
    google_sub: { type: String, default: '' },
    refresh_token: { type: String, default: '', select: false },
    scopes: { type: [String], default: [] },
    provider_id: { type: String, default: '' },
    enabled: { type: Boolean, default: false, index: true },
    status: { type: String, enum: MAILBOX_STATUSES, default: 'PAUSED' },
    started_at: { type: Date, default: null },
    max_per_day: { type: Number, default: null },
    reply_rate: { type: Number, default: null },
    health: { type: Number, default: null },
    last_error: { type: String, default: '' },
    last_error_at: { type: Date, default: null },
    connected_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const WarmupMailboxModel = model<IWarmupMailbox>('WarmupMailbox', mailboxSchema, 'email_warmup_mailboxes');

/** The one settings record (key: 'default'). */
export interface IWarmupSettings {
  _id: Types.ObjectId;
  key: string;
  start_per_day: number;
  ramp_per_day: number;
  max_per_day: number;
  reply_rate: number;
  weekdays_only: boolean;
  window_start: string;
  window_end: string;
  timezone: string;
  /** Random letters and digits every warm-up mail carries, so the pool can find it. */
  tag: string;
  label_name: string;
  languages: string[];
  pause_failure_rate: number;
  updated_by: Types.ObjectId | null;
  updated_at: Date;
}

const settingsSchema = new Schema<IWarmupSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    start_per_day: { type: Number, default: DEFAULT_SETTINGS.start_per_day },
    ramp_per_day: { type: Number, default: DEFAULT_SETTINGS.ramp_per_day },
    max_per_day: { type: Number, default: DEFAULT_SETTINGS.max_per_day },
    reply_rate: { type: Number, default: DEFAULT_SETTINGS.reply_rate },
    weekdays_only: { type: Boolean, default: DEFAULT_SETTINGS.weekdays_only },
    window_start: { type: String, default: DEFAULT_SETTINGS.window_start },
    window_end: { type: String, default: DEFAULT_SETTINGS.window_end },
    timezone: { type: String, default: DEFAULT_SETTINGS.timezone },
    tag: { type: String, required: true },
    label_name: { type: String, default: DEFAULT_SETTINGS.label_name },
    languages: { type: [String], default: [...DEFAULT_SETTINGS.languages] },
    pause_failure_rate: { type: Number, default: DEFAULT_SETTINGS.pause_failure_rate },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: false, updatedAt: 'updated_at' } }
);

export const WarmupSettingsModel = model<IWarmupSettings>('WarmupSettings', settingsSchema, 'email_warmup_settings');

/** One warm-up mail (a new one or a reply) and what became of it in the receiving mailbox. */
export interface IWarmupMessage {
  _id: Types.ObjectId;
  kind: MessageKind;
  from_mailbox: Types.ObjectId;
  from_email: string;
  to_mailbox: Types.ObjectId;
  to_email: string;
  subject: string;
  /** The settings tag it was sent with: a regenerated tag still finds older mail. */
  tag: string;
  /** This mail's own random code next to the tag: the receiving mailbox searches for the pair. */
  code: string;
  status: MessageStatus;
  error: string;
  /** The receiving mailbox's own message id, once it has found the mail. */
  gmail_id: string;
  thread_id: string;
  placement: Placement;
  opened: boolean;
  rescued: boolean;
  important: boolean;
  replied: boolean;
  sent_at: Date;
  checked_at: Date | null;
  created_at: Date;
}

const messageSchema = new Schema<IWarmupMessage>(
  {
    kind: { type: String, enum: MESSAGE_KINDS, required: true },
    from_mailbox: { type: Schema.Types.ObjectId, ref: 'WarmupMailbox', required: true },
    from_email: { type: String, required: true },
    to_mailbox: { type: Schema.Types.ObjectId, ref: 'WarmupMailbox', required: true },
    to_email: { type: String, required: true },
    subject: { type: String, default: '' },
    tag: { type: String, default: '' },
    code: { type: String, default: '' },
    status: { type: String, enum: MESSAGE_STATUSES, required: true },
    error: { type: String, default: '' },
    gmail_id: { type: String, default: '' },
    thread_id: { type: String, default: '' },
    placement: { type: String, enum: PLACEMENTS, default: 'PENDING' },
    opened: { type: Boolean, default: false },
    rescued: { type: Boolean, default: false },
    important: { type: Boolean, default: false },
    replied: { type: Boolean, default: false },
    sent_at: { type: Date, required: true },
    checked_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
messageSchema.index({ from_mailbox: 1, sent_at: -1 });
messageSchema.index({ to_mailbox: 1, placement: 1 });
messageSchema.index({ sent_at: -1 });

export const WarmupMessageModel = model<IWarmupMessage>('WarmupMessage', messageSchema, 'email_warmup_messages');

/** The last DNS + blacklist check of one sending domain. */
export interface IWarmupDomainCheck {
  _id: Types.ObjectId;
  domain: string;
  spf: string;
  dmarc: string;
  dkim_selectors: string[];
  mx: string[];
  blacklisted_on: string[];
  /** Lists that refused to answer (a public resolver, a rate limit): not a listing. */
  unchecked_lists: string[];
  score: number;
  checked_at: Date;
}

const domainCheckSchema = new Schema<IWarmupDomainCheck>({
  domain: { type: String, required: true, unique: true, lowercase: true, trim: true },
  spf: { type: String, default: '' },
  dmarc: { type: String, default: '' },
  dkim_selectors: { type: [String], default: [] },
  mx: { type: [String], default: [] },
  blacklisted_on: { type: [String], default: [] },
  unchecked_lists: { type: [String], default: [] },
  score: { type: Number, default: 0 },
  checked_at: { type: Date, required: true },
});

export const WarmupDomainCheckModel = model<IWarmupDomainCheck>('WarmupDomainCheck', domainCheckSchema, 'email_warmup_domain_checks');
