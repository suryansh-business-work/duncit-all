import { GraphQLError } from 'graphql';
import {
  COMMISSION_COMPONENTS,
  MAX_PODS_PER_MEMBER,
  type CommissionComponent,
  type CommissionOfferStatus,
} from './commissionOffer.rules';

/** The bounds Loyalty's form enforces too — kept equal so a save never fails here first. */
export const OFFER_LIMITS = {
  nameMin: 3,
  nameMax: 80,
  descriptionMax: 600,
  discountMin: 1,
  discountMax: 100,
  podsMin: 1,
  podsMax: MAX_PODS_PER_MEMBER,
  maxDays: 366,
} as const;

const DAY_MS = 24 * 60 * 60_000;

export interface CommissionOfferInput {
  name?: string | null;
  description?: string | null;
  discount_pct?: number | null;
  components?: string[] | null;
  pods_per_member?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  notify_email?: boolean | null;
  notify_whatsapp?: boolean | null;
}

/** A campaign's fields as they are stored. */
export interface CleanOffer {
  name: string;
  description: string;
  discount_pct: number;
  components: CommissionComponent[];
  pods_per_member: number;
  starts_at: Date;
  ends_at: Date;
  notify_email: boolean;
  notify_whatsapp: boolean;
}

export function badOffer(message: string, field?: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });
}

function wholeBetween(value: unknown, min: number, max: number, field: string, label: string): number {
  const n = Number(value);
  if (value === null || value === undefined || !Number.isInteger(n) || n < min || n > max) {
    badOffer(`${label} must be a whole number from ${min} to ${max}`, field);
  }
  return n;
}

function cleanComponents(value: unknown): CommissionComponent[] {
  const list = Array.isArray(value) ? value.map(String) : [];
  const known = COMMISSION_COMPONENTS.filter((component) => list.includes(component));
  if (known.length === 0) badOffer('Choose at least one Duncit charge to reduce', 'components');
  if (list.some((item) => !(COMMISSION_COMPONENTS as readonly string[]).includes(item))) {
    badOffer('Unknown Duncit charge', 'components');
  }
  return known;
}

type TextInput = string | null | undefined;

function cleanInstant(value: TextInput, field: string, label: string): Date {
  const date = new Date(value ?? '');
  if (!value || Number.isNaN(date.getTime())) badOffer(`Pick ${label}`, field);
  return date;
}

function cleanWindow(startsAt: TextInput, endsAt: TextInput, now: Date): { starts_at: Date; ends_at: Date } {
  const starts_at = cleanInstant(startsAt, 'starts_at', 'a start date');
  const ends_at = cleanInstant(endsAt, 'ends_at', 'an end date');
  if (ends_at <= starts_at) badOffer('The end must be after the start', 'ends_at');
  if (ends_at <= now) badOffer('The end date has already passed', 'ends_at');
  if (ends_at.getTime() - starts_at.getTime() > OFFER_LIMITS.maxDays * DAY_MS) {
    badOffer(`An offer can run for at most ${OFFER_LIMITS.maxDays} days`, 'ends_at');
  }
  return { starts_at, ends_at };
}

function cleanName(value: TextInput): string {
  const name = (value ?? '').trim();
  if (name.length < OFFER_LIMITS.nameMin || name.length > OFFER_LIMITS.nameMax) {
    badOffer(`The campaign name must be ${OFFER_LIMITS.nameMin} to ${OFFER_LIMITS.nameMax} characters`, 'name');
  }
  return name;
}

function cleanDescription(value: TextInput): string {
  const description = (value ?? '').trim();
  if (description.length > OFFER_LIMITS.descriptionMax) {
    badOffer(`The description must be at most ${OFFER_LIMITS.descriptionMax} characters`, 'description');
  }
  return description;
}

/** A campaign's input, checked. Every field of it must be there. */
export function cleanOffer(input: CommissionOfferInput, now: Date = new Date()): CleanOffer {
  return {
    name: cleanName(input.name),
    description: cleanDescription(input.description),
    discount_pct: wholeBetween(input.discount_pct, OFFER_LIMITS.discountMin, OFFER_LIMITS.discountMax, 'discount_pct', 'The discount'),
    components: cleanComponents(input.components),
    pods_per_member: wholeBetween(input.pods_per_member, OFFER_LIMITS.podsMin, OFFER_LIMITS.podsMax, 'pods_per_member', 'Pods per member'),
    ...cleanWindow(input.starts_at, input.ends_at, now),
    notify_email: input.notify_email !== false,
    notify_whatsapp: input.notify_whatsapp !== false,
  };
}

/**
 * What an edit may still change. A draft changes freely. Once members were told
 * about it, what they were promised — the discount, what it covers and when it
 * starts — is fixed; its name, its description, its end and its pods can move,
 * and the pods only upwards.
 */
export function assertEditable(
  stored: Pick<CleanOffer, 'discount_pct' | 'components' | 'starts_at' | 'pods_per_member'> & { status: CommissionOfferStatus },
  next: CleanOffer
): void {
  if (stored.status === 'DRAFT') return;
  if (stored.status === 'ENDED') badOffer('This offer has ended and can no longer be edited');
  if (stored.discount_pct !== next.discount_pct) badOffer('The discount is fixed once the offer is published', 'discount_pct');
  const sameCharges =
    stored.components.length === next.components.length && next.components.every((component) => stored.components.includes(component));
  if (!sameCharges) {
    badOffer('What the offer reduces is fixed once it is published', 'components');
  }
  if (stored.starts_at.getTime() !== next.starts_at.getTime()) {
    badOffer('The start date is fixed once the offer is published', 'starts_at');
  }
  if (next.pods_per_member < stored.pods_per_member) {
    badOffer('Pods per member can only be raised once the offer is published', 'pods_per_member');
  }
}

/** The moves a campaign's status may make. */
const NEXT_STATUS: Record<CommissionOfferStatus, readonly CommissionOfferStatus[]> = {
  DRAFT: ['ACTIVE'],
  ACTIVE: ['PAUSED', 'ENDED'],
  PAUSED: ['ACTIVE', 'ENDED'],
  ENDED: [],
};

export function assertStatusMove(from: CommissionOfferStatus, to: CommissionOfferStatus, endsAt: Date, now: Date = new Date()): void {
  if (!NEXT_STATUS[from].includes(to)) badOffer(`A ${from.toLowerCase()} offer cannot become ${to.toLowerCase()}`, 'status');
  if (to === 'ACTIVE' && endsAt <= now) badOffer('Move the end date forward before publishing', 'ends_at');
}
