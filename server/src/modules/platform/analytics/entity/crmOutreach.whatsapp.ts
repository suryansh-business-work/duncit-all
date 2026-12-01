import type { Types } from 'mongoose';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import {
  WA_MESSAGE_STATUSES,
  WaBroadcastModel,
  WaLeadMessageModel,
  WaRecipientModel,
} from '@modules/crm/whatsapp/whatsapp.model.ops';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type CountRow, type PeriodDayKey } from './aggregates';

/** The WhatsApp half of the CRM Outreach page: one-to-one messages, opt-outs and bulk sends. */

/** Every linked WhatsApp account keeps its rows under this key. */
const WA_KEY = 'default';

/** Rows that meet every condition, counted inside a `$group`. */
export const countIf = (...all: object[]) => ({ $sum: { $cond: [{ $and: all }, 1, 0] } });

/** One-to-one messages on the linked accounts. What people post in groups is not outreach. */
const DIRECT = { connection_key: WA_KEY, group_jid: null };
const ANY_STATUS = { $in: [...WA_MESSAGE_STATUSES] };
const SENT_STATUS = { $in: WA_MESSAGE_STATUSES.filter((status) => status !== 'FAILED') };

export interface MessageDay {
  _id: PeriodDayKey;
  sent: number;
  received: number;
}

export const loadMessageDays = (window: AnalyticsWindow) =>
  WaLeadMessageModel.aggregate<MessageDay>([
    { $match: { ...DIRECT, direction: { $in: ['IN', 'OUT'] }, status: ANY_STATUS } },
    ...perDay('sent_at', window, {
      sent: countIf({ $eq: ['$direction', 'OUT'] }, { $ne: ['$status', 'FAILED'] }),
      received: countIf({ $eq: ['$direction', 'IN'] }),
    }),
  ]);

export interface StaffMessages {
  _id: Types.ObjectId;
  count: number;
}

/** Messages a team member wrote by hand. A bulk send is one action, not thousands. */
export const loadStaffMessages = (window: AnalyticsWindow) =>
  WaLeadMessageModel.aggregate<StaffMessages>([
    {
      $match: {
        ...DIRECT,
        direction: 'OUT',
        status: SENT_STATUS,
        sent_at: inRange(window.from, window.to),
        sent_by: { $ne: null },
        broadcast_id: null,
      },
    },
    tallyOf('$sent_by'),
  ]);

export const loadOptOuts = (window: AnalyticsWindow) =>
  WaUserLeadModel.aggregate<CountRow>([{ $match: { connection_key: WA_KEY } }, ...perDay('opted_out_at', window)]);

export interface Broadcast {
  _id: Types.ObjectId;
  started_at: Date;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  replied: number;
}

/** Bulk sends started in either period, with the counts the CRM keeps on each and who answered it. */
export async function loadBroadcasts(window: AnalyticsWindow): Promise<Broadcast[]> {
  const rows = await WaBroadcastModel.find({ connection_key: WA_KEY, ...inEitherPeriod('started_at', window) })
    .select('started_at total sent failed skipped')
    .lean<Array<Omit<Broadcast, 'replied'>>>();
  const replies = await WaRecipientModel.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { broadcast_id: { $in: rows.map((row) => row._id) }, replied_at: { $ne: null } } },
    tallyOf('$broadcast_id'),
  ]);
  const replied = new Map(replies.map((row) => [row._id.toHexString(), row.count]));
  return rows.map((row) => ({ ...row, replied: replied.get(row._id.toHexString()) ?? 0 }));
}
