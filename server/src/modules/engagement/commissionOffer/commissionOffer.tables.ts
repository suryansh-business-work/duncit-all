/**
 * What each Commission Offers table can be sorted and filtered by: the
 * service's queries and the MCP tools' descriptions read the same lists.
 */
import type { TableEntityConfig } from '@utils/table-query';

export const OFFER_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description'],
  sortFields: {
    name: 'name',
    status: 'status',
    discount_pct: 'discount_pct',
    pods_per_member: 'pods_per_member',
    starts_at: 'starts_at',
    ends_at: 'ends_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    status: { type: 'enum' },
    discount_pct: { type: 'number' },
    pods_per_member: { type: 'number' },
    starts_at: { type: 'date' },
    ends_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const OFFER_MEMBER_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: { kind: 'kind', pods_used: 'pods_used', added_at: 'added_at', status: 'status' },
  filterFields: {
    kind: { type: 'enum' },
    status: { type: 'enum' },
    pods_used: { type: 'number' },
    email_state: { type: 'enum' },
    whatsapp_state: { type: 'enum' },
    added_at: { type: 'date' },
  },
  defaultSort: { added_at: -1 },
};

export const OFFER_USAGE_TABLE: TableEntityConfig = {
  searchFields: ['pod_title'],
  sortFields: {
    pod_title: 'pod_title',
    status: 'status',
    discount_pct: 'discount_pct',
    reserved_at: 'reserved_at',
    settled_at: 'settled_at',
    pod_revenue: 'pod_revenue',
    waived_duncit: 'waived_duncit',
  },
  filterFields: {
    pod_title: { type: 'string' },
    kind: { type: 'enum' },
    status: { type: 'enum' },
    discount_pct: { type: 'number' },
    reserved_at: { type: 'date' },
    settled_at: { type: 'date' },
    pod_revenue: { type: 'number' },
    waived_duncit: { type: 'number' },
  },
  defaultSort: { reserved_at: -1 },
};
