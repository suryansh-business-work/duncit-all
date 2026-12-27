import type { StoreComplaintCategory, StoreComplaintStatus } from '../../graphql/legal';

export const COMPLAINT_CATEGORIES = [
  'DELIVERY',
  'DAMAGED_OR_WRONG',
  'QUALITY_OR_EXPIRY',
  'RETURN_OR_REFUND',
  'PRICE_OR_PAYMENT',
  'PRIVACY',
  'OTHER',
] as const satisfies readonly StoreComplaintCategory[];

export const COMPLAINT_CATEGORY_KEYS: Record<StoreComplaintCategory, string> = {
  DELIVERY: 'ecommStore.complaint.category.delivery',
  DAMAGED_OR_WRONG: 'ecommStore.complaint.category.damagedOrWrong',
  QUALITY_OR_EXPIRY: 'ecommStore.complaint.category.qualityOrExpiry',
  RETURN_OR_REFUND: 'ecommStore.complaint.category.returnOrRefund',
  PRICE_OR_PAYMENT: 'ecommStore.complaint.category.priceOrPayment',
  PRIVACY: 'ecommStore.complaint.category.privacy',
  OTHER: 'ecommStore.complaint.category.other',
};

export const COMPLAINT_STATUS: Record<StoreComplaintStatus, { labelKey: string; tone: 'warning' | 'info' | 'success' | 'default'; open: boolean }> = {
  RECEIVED: { labelKey: 'ecommStore.complaint.status.received', tone: 'warning', open: true },
  IN_REVIEW: { labelKey: 'ecommStore.complaint.status.inReview', tone: 'info', open: true },
  RESOLVED: { labelKey: 'ecommStore.complaint.status.resolved', tone: 'success', open: false },
  REJECTED: { labelKey: 'ecommStore.complaint.status.rejected', tone: 'default', open: false },
};
