import { Schema } from 'mongoose';
import { appFormat } from '@utils/app-time';
import { badIntake, requiredText } from './redress.intake';

/**
 * The yearly self-audit for dark patterns the E-Commerce Rules ask for, and who
 * signed it. Duncit and the pet store each record their own. Blank until one is done.
 */
export interface DarkPatternAudit {
  /** The day it was done, as yyyy-MM-dd. */
  audited_on: string;
  certified_by: string;
}

export const darkPatternAuditSchema = new Schema<DarkPatternAudit>(
  {
    audited_on: { type: String, default: '', maxlength: 10 },
    certified_by: { type: String, default: '', trim: true, maxlength: 120 },
  },
  { _id: false }
);

/** The audit is a yearly one: after this many days its certificate is no longer shown. */
const VALID_DAYS = 365;
const DAY_MS = 86_400_000;
const DAY_PATTERN = 'yyyy-MM-dd';

export interface DarkPatternAuditInput {
  audited_on?: string | null;
  certified_by?: string | null;
}

/** Midnight UTC of a yyyy-MM-dd day, or NaN when the text is not a real day. */
function dayStart(text: string): number {
  const time = Date.parse(`${text}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) return Number.NaN;
  return time;
}

export function cleanDarkPatternAudit(input: DarkPatternAuditInput, now = new Date()): DarkPatternAudit {
  const audited_on = requiredText('Audit date', input.audited_on, 10);
  if (Number.isNaN(dayStart(audited_on))) badIntake('Enter a valid audit date');
  if (audited_on > appFormat(now, DAY_PATTERN)) badIntake('The audit date cannot be in the future');
  return { audited_on, certified_by: requiredText('Certified by', input.certified_by, 120) };
}

export function darkPatternAuditOut(audit: Partial<DarkPatternAudit> | null | undefined, now = new Date()) {
  const audited_on = audit?.audited_on ?? '';
  const certified_by = audit?.certified_by ?? '';
  // A blank or broken day gives NaN, which is never inside the year.
  const age = (dayStart(appFormat(now, DAY_PATTERN)) - dayStart(audited_on)) / DAY_MS;
  return { audited_on, certified_by, current: certified_by !== '' && age >= 0 && age < VALID_DAYS };
}
