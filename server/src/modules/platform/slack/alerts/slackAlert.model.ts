import { Schema, model, type Document } from 'mongoose';
import { SLACK_ALERT_EVENT_KEYS, SLACK_ALERT_PORTALS, type SlackAlertEventKey, type SlackAlertPortal } from './slackAlert.events';

/**
 * Where one kind of event is announced on Slack.
 *
 * One row per event (SOS alert, ticket, withdrawal request…). No row, or an
 * empty channel, means that event is not announced — the record itself is
 * always saved by its own module first; Slack only repeats it.
 *
 * The channel name is kept beside the id so a channel the bot can no longer
 * see still shows by name on the settings card instead of as a bare C0123.
 */
export interface ISlackAlertRoute extends Document {
  event: SlackAlertEventKey;
  portal: SlackAlertPortal;
  channel_id: string;
  channel_name: string;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

const routeSchema = new Schema<ISlackAlertRoute>(
  {
    event: { type: String, enum: SLACK_ALERT_EVENT_KEYS, required: true, unique: true },
    portal: { type: String, enum: SLACK_ALERT_PORTALS, required: true, index: true },
    channel_id: { type: String, default: '', trim: true },
    channel_name: { type: String, default: '', trim: true },
    updated_by: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'slack_alert_routes' }
);

export const SlackAlertRouteModel = model<ISlackAlertRoute>('SlackAlertRoute', routeSchema);

export type SlackAlertStatus = 'SENT' | 'FAILED';
export const SLACK_ALERT_STATUSES: readonly SlackAlertStatus[] = ['SENT', 'FAILED'];

/**
 * One announcement attempt — what Communications > Slack > Logs lists.
 *
 * Written for every post that was tried, sent or failed, never for an event
 * with no channel picked: that is a choice, not a delivery, and logging it
 * would bury the real rows under every ticket filed while Slack is off.
 */
export interface ISlackAlertLog extends Document {
  event: SlackAlertEventKey;
  portal: SlackAlertPortal;
  status: SlackAlertStatus;
  channel_id: string;
  channel_name: string;
  /** Slack's message id; empty when the post failed. */
  ts: string;
  /** The message's own Slack link, so a log row opens the post itself. */
  permalink: string;
  error: string;
  /** The record the post is about (ticket, SOS, withdrawal…). */
  entity_id: string;
  /** Its human reference — TKT-000042, WDR-0007 — what staff search by. */
  reference: string;
  title: string;
  summary: string;
  /** The full Support / Finance portal URL the post's button opens. */
  link_url: string;
  created_at: Date;
}

const logSchema = new Schema<ISlackAlertLog>(
  {
    event: { type: String, enum: SLACK_ALERT_EVENT_KEYS, required: true, index: true },
    portal: { type: String, enum: SLACK_ALERT_PORTALS, required: true, index: true },
    status: { type: String, enum: SLACK_ALERT_STATUSES, required: true, index: true },
    channel_id: { type: String, default: '', index: true },
    channel_name: { type: String, default: '' },
    ts: { type: String, default: '' },
    permalink: { type: String, default: '' },
    error: { type: String, default: '' },
    entity_id: { type: String, default: '', index: true },
    reference: { type: String, default: '' },
    title: { type: String, default: '' },
    summary: { type: String, default: '' },
    link_url: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'slack_alert_logs' }
);

// The logs page opens newest-first and filters by portal/status inside that order.
logSchema.index({ created_at: -1 });
logSchema.index({ portal: 1, created_at: -1 });

export const SlackAlertLogModel = model<ISlackAlertLog>('SlackAlertLog', logSchema);
