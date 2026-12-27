import { createRedressDesk } from '@services/redress/redressDesk';
import { cappedText, cleanComplaint, type ComplaintInput } from '@services/redress/redress.intake';
import type { TableEntityConfig } from '@utils/table-query';
import { sendStoreGrievanceAcknowledgement, sendStoreGrievanceUpdate } from './storeGrievance.email';
import {
  STORE_GRIEVANCE_CATEGORIES,
  StoreGrievanceModel,
  type IStoreGrievance,
  type StoreGrievanceCategory,
} from './storeGrievance.model';

/** The E-Commerce Rules allow one month. Twenty-eight days is inside it in every month. */
export const STORE_REDRESS_DAYS = 28;

const TABLE: TableEntityConfig = {
  searchFields: ['grievance_no', 'name', 'email', 'phone', 'order_no', 'subject', 'description'],
  sortFields: {
    grievance_no: 'grievance_no',
    name: 'name',
    order_no: 'order_no',
    category: 'category',
    subject: 'subject',
    status: 'status',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    grievance_no: { type: 'string' },
    name: { type: 'string' },
    order_no: { type: 'string' },
    subject: { type: 'string' },
    category: { type: 'enum' },
    status: { type: 'enum' },
    created_at: { type: 'date' },
    updated_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export interface StoreGrievanceInput extends ComplaintInput {
  category?: StoreGrievanceCategory;
  order_no?: string;
}

/** The pet store's complaints desk: its own queue, numbers, staff and emails. */
export const storeGrievanceService = createRedressDesk<IStoreGrievance, StoreGrievanceInput>({
  model: StoreGrievanceModel,
  component: 'store-grievance',
  desk: 'STORE',
  redressDays: STORE_REDRESS_DAYS,
  noun: 'store complaint',
  table: TABLE,
  clean: (input) => ({
    ...cleanComplaint(input),
    category: input.category && STORE_GRIEVANCE_CATEGORIES.includes(input.category) ? input.category : 'OTHER',
    order_no: cappedText('Order number', input.order_no, 60),
  }),
  extra: (doc) => ({ category: doc.category, order_no: doc.order_no }),
  alertLines: (doc) => [`About: ${doc.category}`, `Order: ${doc.order_no || 'not given'}`],
  acknowledge: sendStoreGrievanceAcknowledgement,
  announce: sendStoreGrievanceUpdate,
});
