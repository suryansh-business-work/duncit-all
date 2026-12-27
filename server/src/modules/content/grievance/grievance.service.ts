import { nextEntityNo } from '@modules/venues/entityIdCounter';
import { createRedressDesk } from '@services/redress/redressDesk';
import { cappedText, cleanComplaint, cleanOfficer, type ComplaintInput, type OfficerInput } from '@services/redress/redress.intake';
import type { TableEntityConfig } from '@utils/table-query';
import { sendGrievanceAcknowledgement, sendGrievanceStatusUpdate } from './grievance.email';
import { GRIEVANCE_SOURCES, GrievanceTicketModel, type GrievanceSource, type IGrievanceTicket } from './grievanceTicket.model';
import { GrievanceOfficerModel, type IGrievanceOfficer } from './grievanceOfficer.model';

/**
 * Days Duncit gives itself to redress a grievance. The E-Commerce Rules allow a
 * month, but Duncit also carries what members post, and the IT Rules, 2021 give
 * fifteen days for that; one limit for all keeps the stricter one.
 */
export const GRIEVANCE_REDRESS_DAYS = 15;

const officerToPub = (o: IGrievanceOfficer | null) => ({
  name: o?.name ?? '',
  designation: o?.designation ?? '',
  email: o?.email ?? '',
  phone: o?.phone ?? '',
  address: o?.address ?? '',
  updated_at: o?.updated_at ? o.updated_at.toISOString() : null,
});

/**
 * Allowlists for the shared table engine (grievanceTicketsTable — DUNCIT TABLE
 * CONTRACT v1). The id leads because it is the handle a complainant quotes
 * back when they chase their grievance.
 */
const GRIEVANCE_TABLE_CONFIG: TableEntityConfig = {
  searchFields: [
    'grievance_no',
    'name',
    'email',
    'phone',
    'support_ticket_ref',
    'subject',
    'description',
  ],
  sortFields: {
    grievance_no: 'grievance_no',
    name: 'name',
    email: 'email',
    phone: 'phone',
    support_ticket_ref: 'support_ticket_ref',
    subject: 'subject',
    status: 'status',
    source: 'source',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    grievance_no: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    phone: { type: 'string' },
    support_ticket_ref: { type: 'string' },
    subject: { type: 'string' },
    status: { type: 'enum' },
    source: { type: 'enum' },
    created_at: { type: 'date' },
    updated_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

interface SubmitInput extends ComplaintInput {
  address?: string;
  support_ticket_ref?: string;
  source?: GrievanceSource;
}

const desk = createRedressDesk<IGrievanceTicket, SubmitInput>({
  model: GrievanceTicketModel,
  component: 'grievance',
  desk: 'LEGAL',
  redressDays: GRIEVANCE_REDRESS_DAYS,
  noun: 'grievance',
  table: GRIEVANCE_TABLE_CONFIG,
  clean: (input) => ({
    ...cleanComplaint(input),
    address: cappedText('Address', input.address, 500),
    support_ticket_ref: cappedText('Support ticket reference', input.support_ticket_ref, 60),
    source: input.source && GRIEVANCE_SOURCES.includes(input.source) ? input.source : 'APP',
  }),
  extra: (doc) => ({
    source: doc.source,
    address: doc.address ?? '',
    support_ticket_ref: doc.support_ticket_ref ?? '',
  }),
  alertLines: (doc) => [`Source: ${doc.source}`],
  acknowledge: sendGrievanceAcknowledgement,
  announce: sendGrievanceStatusUpdate,
});

export const grievanceService = {
  ...desk,

  /** The published Grievance Officer. Readable by anyone — that is the point of it. */
  async officer() {
    return officerToPub(await GrievanceOfficerModel.findOne({ key: 'default' }));
  },

  async saveOfficer(input: OfficerInput) {
    const doc = await GrievanceOfficerModel.findOneAndUpdate(
      { key: 'default' },
      { $set: cleanOfficer(input) },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return officerToPub(doc);
  },

  /**
   * Give an id to any grievance that has none.
   *
   * The hook that mints them fires on INSERT, so anything written by a path
   * that bypasses it would sit in the queue showing a dash where its permanent
   * handle belongs. Idempotent, and it only looks for the missing.
   */
  async backfillIds(): Promise<{ repaired: number }> {
    const idless = await GrievanceTicketModel.find({
      $or: [{ grievance_no: null }, { grievance_no: { $exists: false } }, { grievance_no: '' }],
    }).select('_id');
    for (const doc of idless) {
      doc.grievance_no = await nextEntityNo('GRV', 'grievance');
      await doc.save();
    }
    return { repaired: idless.length };
  },
};
