import type { StatusColorMap } from '@duncit/ui';
import type { ComplaintStatus, StoreComplaint } from './queries';

export const COMPLAINT_STATUS_KEYS: Record<ComplaintStatus, string> = {
  RECEIVED: 'ecommPortal.complaints.status.received',
  IN_REVIEW: 'ecommPortal.complaints.status.inReview',
  RESOLVED: 'ecommPortal.complaints.status.resolved',
  REJECTED: 'ecommPortal.complaints.status.rejected',
};

export const COMPLAINT_STATUS_COLORS: StatusColorMap = {
  RECEIVED: 'warning',
  IN_REVIEW: 'info',
  RESOLVED: 'success',
  REJECTED: 'default',
};

export const COMPLAINT_CATEGORY_KEYS: Record<string, string> = {
  DELIVERY: 'ecommPortal.complaints.category.delivery',
  DAMAGED_OR_WRONG: 'ecommPortal.complaints.category.damagedOrWrong',
  QUALITY_OR_EXPIRY: 'ecommPortal.complaints.category.qualityOrExpiry',
  RETURN_OR_REFUND: 'ecommPortal.complaints.category.returnOrRefund',
  PRICE_OR_PAYMENT: 'ecommPortal.complaints.category.priceOrPayment',
  PRIVACY: 'ecommPortal.complaints.category.privacy',
  OTHER: 'ecommPortal.complaints.category.other',
};

/** Open and past the legal time limit. */
export const isOverdue = (complaint: Pick<StoreComplaint, 'status' | 'redress_due_at'>, now = Date.now()): boolean =>
  (complaint.status === 'RECEIVED' || complaint.status === 'IN_REVIEW') && Date.parse(complaint.redress_due_at) < now;
