import type { MockedResponse } from '@apollo/client/testing';
import type { GrievanceOfficer, GrievanceTicket, LegalInfo } from '@duncit/gql-types';
import {
  GRIEVANCE_OFFICER,
  GRIEVANCE_STATS,
  SAVE_DARK_PATTERN_AUDIT,
  SAVE_GRIEVANCE_OFFICER,
  SAVE_LEGAL_INFO,
  UPDATE_GRIEVANCE_STATUS,
} from '../../src/graphql/grievance';

/**
 * Grievance-desk mocks: the ticket queue's `GrievanceFields` projection and the
 * published Grievance Officer record, both typed from the generated schema.
 */
const ISO = '2026-03-04T09:30:00.000Z';

export type GrievanceTicketMock = Pick<
  GrievanceTicket,
  | 'id'
  | 'grievance_no'
  | 'source'
  | 'name'
  | 'email'
  | 'phone'
  | 'address'
  | 'support_ticket_ref'
  | 'subject'
  | 'description'
  | 'status'
  | 'resolution'
  | 'resolved_at'
  | 'acknowledged_at'
  | 'redress_due_at'
  | 'history'
  | 'handled_by_name'
  | 'created_at'
  | 'updated_at'
> & { __typename: 'GrievanceTicket' };

export const makeGrievanceTicket = (
  over: Partial<GrievanceTicketMock> = {},
): GrievanceTicketMock => ({
  __typename: 'GrievanceTicket',
  id: 'grv-1',
  grievance_no: 'GRV-000123',
  source: 'APP',
  name: 'Asha Rao',
  email: 'asha.rao@example.com',
  phone: '+91 98765 43210',
  address: '12 MG Road, Bengaluru',
  support_ticket_ref: 'ST-000981',
  subject: 'Refund for the cancelled badminton pod',
  description: 'The host cancelled DUN-POD-4821 and my ₹499 has not come back.',
  status: 'IN_REVIEW',
  resolution: '',
  resolved_at: null,
  acknowledged_at: ISO,
  redress_due_at: '2099-03-19T09:30:00.000Z',
  history: [],
  handled_by_name: '',
  created_at: ISO,
  updated_at: ISO,
  ...over,
});

export const updateGrievanceStatusMock = (
  ticket: GrievanceTicketMock = makeGrievanceTicket(),
): MockedResponse => ({
  request: { query: UPDATE_GRIEVANCE_STATUS, variables: () => true },
  result: { data: { updateGrievanceStatus: ticket } },
});

export const updateGrievanceStatusErrorMock = (message: string): MockedResponse => ({
  request: { query: UPDATE_GRIEVANCE_STATUS, variables: () => true },
  result: { errors: [{ message }] },
});

export type GrievanceOfficerMock = Pick<
  GrievanceOfficer,
  'name' | 'designation' | 'email' | 'phone' | 'address' | 'updated_at'
> & { __typename: 'GrievanceOfficer' };

export const makeGrievanceOfficer = (
  over: Partial<GrievanceOfficerMock> = {},
): GrievanceOfficerMock => ({
  __typename: 'GrievanceOfficer',
  name: 'Priya Sharma',
  designation: 'Grievance Officer',
  email: 'grievance@duncit.com',
  phone: '+91 98765 43210',
  address: 'Duncit HQ, Bengaluru',
  updated_at: ISO,
  ...over,
});

export type LegalInfoMock = LegalInfo & { __typename: 'LegalInfo' };

export const makeLegalInfo = (over: Partial<LegalInfoMock> = {}): LegalInfoMock => ({
  __typename: 'LegalInfo',
  legal_name: 'Example Events Company',
  entity_type: '',
  registration_no: '',
  gstin: '',
  registered_address: '1 Test Road',
  business_address: '',
  support_email: 'support@example.com',
  support_phone: '+91 90000 00000',
  dark_pattern_audit: { __typename: 'DarkPatternAudit', audited_on: '', certified_by: '', current: false },
  updated_at: null,
  ...over,
});

/** The page reads both published records together. */
export const grievanceOfficerMock = (
  officer: GrievanceOfficerMock = makeGrievanceOfficer(),
  legalInfo: LegalInfoMock = makeLegalInfo(),
): MockedResponse => ({
  request: { query: GRIEVANCE_OFFICER },
  result: { data: { grievanceOfficer: officer, legalInfo } },
});

export const saveAuditMock = (
  input: { audited_on: string; certified_by: string },
  legalInfo: LegalInfoMock,
): MockedResponse => ({
  request: { query: SAVE_DARK_PATTERN_AUDIT, variables: { input } },
  result: { data: { saveDarkPatternAudit: legalInfo } },
});

export const saveAuditErrorMock = (message: string): MockedResponse => ({
  request: { query: SAVE_DARK_PATTERN_AUDIT, variables: () => true },
  result: { errors: [{ message }] },
});

export const saveLegalInfoMock = (legalInfo: LegalInfoMock): MockedResponse => ({
  request: { query: SAVE_LEGAL_INFO, variables: () => true },
  result: { data: { saveLegalInfo: legalInfo } },
});

export const grievanceStatsMock = (overdue: number): MockedResponse => ({
  request: { query: GRIEVANCE_STATS },
  result: { data: { grievanceStats: { __typename: 'GrievanceStats', overdue } } },
});

export const saveGrievanceOfficerMock = (
  officer: GrievanceOfficerMock = makeGrievanceOfficer(),
): MockedResponse => ({
  request: { query: SAVE_GRIEVANCE_OFFICER, variables: () => true },
  result: { data: { saveGrievanceOfficer: officer } },
});

export const saveGrievanceOfficerErrorMock = (message: string): MockedResponse => ({
  request: { query: SAVE_GRIEVANCE_OFFICER, variables: () => true },
  result: { errors: [{ message }] },
});
