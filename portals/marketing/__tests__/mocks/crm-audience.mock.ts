import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import {
  CREATE_CRM_AUDIENCE_LIST,
  CRM_AUDIENCE_COUNTS,
  CRM_AUDIENCE_FIELDS,
  CRM_AUDIENCE_PREVIEW,
} from '../../src/pages/crm-audience-page/queries';
import type { CrmAudienceCounts, CrmAudienceField, CrmAudienceLead, LeadType } from '../../src/pages/crm-audience-page/types';

/** CRM audience mocks: the filters the server offers, the counts it answers with and the leads it lists. */
const ALL: LeadType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'];

export const makeCrmField = (over: Partial<CrmAudienceField> = {}): CrmAudienceField => ({
  key: 'city',
  group: 'LOCATION',
  kind: 'ENUM',
  ops: ['in', 'not_in'],
  lead_types: ALL,
  label: '',
  options: [
    { value: 'Pune', label: 'Pune' },
    { value: 'Goa', label: 'Goa' },
  ],
  ...over,
});

/** What only a WhatsApp lead has, and the one list of values that is not the same for every lead type. */
export const WA_FIELDS: CrmAudienceField[] = [
  makeCrmField({
    key: 'lead_status',
    group: 'PIPELINE',
    lead_types: [...ALL, 'WA_USER_LEAD'],
    options: [
      { value: 'New', label: 'New', lead_types: ALL },
      { value: 'Qualified', label: 'Qualified', lead_types: ['HOST_LEAD'] },
      { value: 'NEW', label: 'NEW', lead_types: ['WA_USER_LEAD'] },
      { value: 'NOT_INTERESTED', label: 'NOT_INTERESTED', lead_types: ['WA_USER_LEAD'] },
    ],
  }),
  makeCrmField({ key: 'wa_stage', group: 'WHATSAPP', lead_types: ['WA_USER_LEAD'], options: [{ value: 'REPLIED', label: 'REPLIED' }] }),
];

/** One field of each kind a filter row can take. */
export const CRM_FIELDS: CrmAudienceField[] = [
  makeCrmField({ key: 'has_email', group: 'CONTACT', kind: 'BOOLEAN', ops: ['is_true', 'is_false'], options: [] }),
  makeCrmField(),
  makeCrmField({ key: 'area', kind: 'TEXT', ops: ['contains', 'not_contains', 'set', 'not_set'], options: [] }),
  makeCrmField({ key: 'near', kind: 'NEAR', ops: ['near'], options: [{ value: 'Pune', label: 'Pune' }] }),
  makeCrmField({ key: 'quality_score', group: 'QUALITY', kind: 'NUMBER', ops: ['between', 'gte', 'lte', 'set', 'not_set'], options: [] }),
  makeCrmField({ key: 'created_at', group: 'DATES', kind: 'DATE', ops: ['between', 'last_days', 'not_last_days', 'set', 'not_set'], options: [] }),
  makeCrmField({ key: 'last_call', group: 'ACTIVITY', kind: 'ACTIVITY', ops: ['last_days', 'not_last_days', 'ever', 'never'], options: [] }),
  makeCrmField({
    key: 'capacity_min',
    group: 'VENUE',
    kind: 'NUMBER',
    ops: ['between', 'gte', 'lte', 'set', 'not_set'],
    lead_types: ['VENUE_LEAD'],
    options: [],
  }),
  makeCrmField({
    key: 'custom:tier',
    group: 'CUSTOM',
    label: 'Tier',
    lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
    options: [{ value: 'gold', label: 'Gold' }],
  }),
];

export const crmFieldMap = (fields = CRM_FIELDS) => new Map(fields.map((field) => [field.key, field]));

export const makeCrmCounts = (over: Partial<CrmAudienceCounts> = {}): CrmAudienceCounts => ({
  total: 1284,
  by_type: [{ lead_type: 'VENUE_LEAD', count: 1284 }],
  with_email: 900,
  with_whatsapp: 1100,
  unique_emails: 850,
  ...over,
});

export const makeCrmLead = (over: Partial<CrmAudienceLead> = {}): CrmAudienceLead => ({
  id: 'v1',
  lead_type: 'VENUE_LEAD',
  name: 'Clay Studio',
  city: 'Pune',
  area: 'Baner',
  lead_status: 'New',
  priority: 'High',
  lead_source: 'Referral',
  assigned_to: 'Ravi',
  quality_score: 82,
  email: 'a***@example.com',
  phone: '******3210',
  last_activity_at: '2026-11-05T00:00:00.000Z',
  created_at: '2026-11-01T00:00:00.000Z',
  ...over,
});

const rejection = (message: string) => ({ result: { errors: [new GraphQLError(message)] } });

const gqlCounts = (counts: CrmAudienceCounts) => ({
  __typename: 'CrmAudienceCounts',
  ...counts,
  by_type: counts.by_type.map((row) => ({ __typename: 'CrmAudienceTypeCount', ...row })),
});

export const crmAudienceFieldsMock = (fields = CRM_FIELDS, failWith?: string): MockedResponse => ({
  request: { query: CRM_AUDIENCE_FIELDS },
  ...(failWith
    ? rejection(failWith)
    : {
        result: {
          data: {
            crmAudienceFields: fields.map((field) => ({
              __typename: 'CrmAudienceField',
              ...field,
              options: field.options.map((option) => ({ __typename: 'CrmAudienceFieldOption', lead_types: null, ...option })),
            })),
          },
        },
      }),
});

/** The counts behind one definition, exactly as the form must have sent it. */
export const crmAudiencePreviewMock = (definition: unknown, counts = makeCrmCounts(), failWith?: string): MockedResponse => ({
  request: { query: CRM_AUDIENCE_PREVIEW, variables: { definition } as Record<string, unknown> },
  ...(failWith ? rejection(failWith) : { result: { data: { crmAudiencePreview: gqlCounts(counts) } } }),
});

export const crmAudienceCountsMock = (list_id = 'l1', counts = makeCrmCounts(), failWith?: string): MockedResponse => ({
  request: { query: CRM_AUDIENCE_COUNTS, variables: { list_id } },
  ...(failWith ? rejection(failWith) : { result: { data: { crmAudienceCounts: gqlCounts(counts) } } }),
});

export const createCrmAudienceListMock = (input: Record<string, unknown>, failWith?: string): MockedResponse => ({
  request: { query: CREATE_CRM_AUDIENCE_LIST, variables: { input } },
  ...(failWith
    ? rejection(failWith)
    : { result: { data: { createCrmAudienceList: { __typename: 'AudienceList', id: 'l9', name: String(input.name) } } } }),
});

/** Every lead of the type a new CRM audience starts on. */
export const ALL_VENUES = { lead_types: ['VENUE_LEAD'], search: '', match: 'ALL', groups: [] };
