import type { PipelineStage } from 'mongoose';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { escapedSearchRegex } from '@utils/table-query';
import { WA_BLANK } from './crmAudience.fields';
import { EVERYTHING, allOf, anyOf, type AudienceLeadType, type Filter } from './crmAudience.types';

/**
 * Where each kind of lead is stored, and how one of them reads as a lead of an
 * audience. The CRM's five share one shape. A WhatsApp lead has a number where
 * they have contacts and a stage where they have a status, so it is read into
 * the same shape here and nowhere else.
 */

/** The reads an audience makes of a collection of leads, the same on every model. */
export interface LeadCollection {
  aggregate<T>(pipeline: PipelineStage[]): { allowDiskUse(allow: boolean): PromiseLike<T[]> } & PromiseLike<T[]>;
  distinct(path: string, filter: Filter): Promise<unknown[]>;
  collection: { name: string };
}

export interface LeadSource {
  leads: LeadCollection;
  /** Which of the collection's documents are leads at all, whatever a filter says. */
  scope: Filter;
  /** A lead's name and its contacts, as a projection reads them off what is stored. */
  name: unknown;
  contacts: unknown;
  /** What else a table row shows. */
  row: Readonly<Record<string, unknown>>;
  /** What else a send reads. */
  consent: Readonly<Record<string, unknown>>;
  /**
   * A free-text search. By name and place only: matching an address or a number
   * somebody may not read would be reading it.
   */
  search: (text: string) => Filter;
}

/** A name with something in it that is not a phone number. Some are a number and nothing else. */
const WORDED = /[^\d\s+().-]/;
const worded = (path: string, text: RegExp): Filter => allOf([{ [path]: text }, { [path]: WORDED }]);

/** Somebody's number or address, put where a name, a website or a handle goes. */
const CONTACT_LINK = /\bwa\.me\b|whatsapp\.com|\btel:|\bmailto:|[^\s/]@[^\s/]/i;
/** For text the list does not show: what is found in it is all a marketer learns of it. */
const unshown = (path: string, text: RegExp): Filter => allOf([{ [path]: text }, { [path]: WORDED }, { [path]: { $not: CONTACT_LINK } }]);

const crmSource = (type: CrmLeadEntityType, links: readonly string[] = ['website']): LeadSource => ({
  // A union of five models; the reads made here are the same on each.
  leads: LEAD_MODELS[type] as unknown as LeadCollection,
  scope: EVERYTHING,
  name: `$${LEAD_NAME_FIELDS[type]}`,
  contacts: '$contacts',
  row: {
    lead_status: 1,
    priority: 1,
    lead_source: 1,
    assigned_to: 1,
    quality_score: { $ifNull: ['$quality.score', null] },
    last_activity_at: { $max: '$activity_log.created_at' },
    created_at: 1,
  },
  consent: {},
  search: (text) => {
    const found = escapedSearchRegex(text);
    return anyOf([
      ...[LEAD_NAME_FIELDS[type], 'city', 'area'].map((path): Filter => ({ [path]: found })),
      { contacts: { $elemMatch: unshown('name', found) } },
      ...links.map((path) => unshown(path, found)),
    ]);
  },
});

/** The one WhatsApp account linked. Rows of any other are not leads of this CRM. */
export const WA_SCOPE: Filter = { connection_key: 'default' };
/** Where every WhatsApp lead came from, under the name the CRM gives that lead source. */
export const WA_LEAD_SOURCE = 'WhatsApp';

const isWorded = (path: string) => ({ $regexMatch: { input: { $ifNull: [path, ''] }, regex: WORDED } });
const WA_NAME = { $cond: [isWorded('$name'), '$name', { $cond: [isWorded('$push_name'), '$push_name', ''] }] };

const waSource: LeadSource = {
  leads: WaUserLeadModel as unknown as LeadCollection,
  scope: WA_SCOPE,
  name: WA_NAME,
  // Stored without its plus; with it, the number is read as the country's it says, never the default one's.
  contacts: [{ name: WA_NAME, whatsapp_number: { $concat: ['+', '$phone'] } }],
  row: {
    lead_status: { $ifNull: ['$stage', WA_BLANK.stage] },
    lead_source: { $literal: WA_LEAD_SOURCE },
    quality_score: { $literal: null },
    last_activity_at: '$last_message_at',
    created_at: '$imported_at',
  },
  consent: {
    consent: {
      do_not_campaign: { $eq: ['$do_not_campaign', true] },
      opted_out_at: { $ifNull: ['$opted_out_at', null] },
      number_status: { $ifNull: ['$number_status', WA_BLANK.number_status] },
    },
  },
  search: (text) => {
    const found = escapedSearchRegex(text);
    return anyOf([worded('name', found), worded('push_name', found), { city: found }, { area: found }]);
  },
};

export const SOURCES: Readonly<Record<AudienceLeadType, LeadSource>> = {
  VENUE_LEAD: crmSource('VENUE_LEAD'),
  HOST_LEAD: crmSource('HOST_LEAD'),
  ECOMM_LEAD: crmSource('ECOMM_LEAD'),
  CREATOR_LEAD: crmSource('CREATOR_LEAD', ['website', 'handle']),
  COMMUNITY_LEAD: crmSource('COMMUNITY_LEAD'),
  WA_USER_LEAD: waSource,
};
