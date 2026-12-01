import { Chip } from '@mui/material';
import type { Translator } from '@duncit/app-settings';
import type { CommissionComponent, MessageState, OfferGroup, OfferKind, OfferState, OfferStatus, UsageStatus } from './queries';

type T = Translator['t'];
type ChipColor = 'success' | 'info' | 'default' | 'error' | 'warning' | 'primary';

const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/** Literal keys per value — the localization gate greps for `t('…')`. */
export const componentLabels = (t: T): Record<CommissionComponent, string> => ({
  PLATFORM_FEE: t('loyalty.commissionOffers.componentPlatformFee'),
  HOST_COMMISSION: t('loyalty.commissionOffers.componentHostCommission'),
  VENUE_COMMISSION: t('loyalty.commissionOffers.componentVenueCommission'),
  CLUB_ADMIN: t('loyalty.commissionOffers.componentClubAdmin'),
});

export const stateLabels = (t: T): Record<OfferState, string> => ({
  DRAFT: t('loyalty.commissionOffers.stateDraft'),
  SCHEDULED: t('loyalty.commissionOffers.stateScheduled'),
  RUNNING: t('loyalty.commissionOffers.stateRunning'),
  PAUSED: t('loyalty.commissionOffers.statePaused'),
  ENDED: t('loyalty.commissionOffers.stateEnded'),
});

/** The stored status: what the list filters on, since its dates are not part of it. */
const statusLabels = (t: T): Record<OfferStatus, string> => ({
  DRAFT: t('loyalty.commissionOffers.stateDraft'),
  ACTIVE: t('loyalty.commissionOffers.statusActive'),
  PAUSED: t('loyalty.commissionOffers.statePaused'),
  ENDED: t('loyalty.commissionOffers.stateEnded'),
});

export const kindLabels = (t: T): Record<OfferKind, string> => ({
  HOST: t('loyalty.commissionOffers.kindHost'),
  VENUE: t('loyalty.commissionOffers.kindVenue'),
});

export const messageLabels = (t: T): Record<MessageState, string> => ({
  PENDING: t('loyalty.commissionOffers.messagePending'),
  SENT: t('loyalty.commissionOffers.messageSent'),
  SKIPPED: t('loyalty.commissionOffers.messageSkipped'),
  FAILED: t('loyalty.commissionOffers.messageFailed'),
});

export const usageLabels = (t: T): Record<UsageStatus, string> => ({
  RESERVED: t('loyalty.commissionOffers.usageReserved'),
  REDEEMED: t('loyalty.commissionOffers.usageRedeemed'),
  RELEASED: t('loyalty.commissionOffers.usageReleased'),
});

export const groupLabels = (t: T): Record<OfferGroup, string> => ({
  ALL_HOSTS: t('loyalty.commissionOffers.groupAllHosts'),
  NEW_HOSTS: t('loyalty.commissionOffers.groupNewHosts'),
  EXISTING_HOSTS: t('loyalty.commissionOffers.groupExistingHosts'),
  ALL_VENUES: t('loyalty.commissionOffers.groupAllVenues'),
});

export const statusOptions = (t: T) => optionsOf(statusLabels(t));
export const kindOptions = (t: T) => optionsOf(kindLabels(t));
export const messageOptions = (t: T) => optionsOf(messageLabels(t));
export const usageOptions = (t: T) => optionsOf(usageLabels(t));

const STATE_COLORS: Record<OfferState, ChipColor> = {
  DRAFT: 'default',
  SCHEDULED: 'info',
  RUNNING: 'success',
  PAUSED: 'warning',
  ENDED: 'default',
};

const MESSAGE_COLORS: Record<MessageState, ChipColor> = {
  PENDING: 'default',
  SENT: 'success',
  SKIPPED: 'default',
  FAILED: 'error',
};

const USAGE_COLORS: Record<UsageStatus, ChipColor> = {
  RESERVED: 'info',
  REDEEMED: 'success',
  RELEASED: 'default',
};

/** "No commission" at 100%, "40% off" below it. */
export const discountLabel = (pct: number, t: T): string =>
  pct >= 100 ? t('loyalty.commissionOffers.discountFree') : t('loyalty.commissionOffers.discountOff', { vars: { pct } });

export function StateChip({ state, t }: Readonly<{ state: OfferState; t: T }>) {
  return <Chip size="small" color={STATE_COLORS[state]} label={stateLabels(t)[state]} sx={{ fontWeight: 800 }} />;
}

export function MessageChip({ state, t }: Readonly<{ state: MessageState; t: T }>) {
  return <Chip size="small" variant="outlined" color={MESSAGE_COLORS[state]} label={messageLabels(t)[state]} />;
}

export function UsageChip({ status, t }: Readonly<{ status: UsageStatus; t: T }>) {
  return <Chip size="small" variant="outlined" color={USAGE_COLORS[status]} label={usageLabels(t)[status]} sx={{ fontWeight: 800 }} />;
}
