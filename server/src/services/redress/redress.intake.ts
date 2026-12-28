import { GraphQLError } from 'graphql';

/**
 * Checks on what a complainant (or staff, for the officer and company details)
 * typed. The forms check too, but the mutations are reachable without an
 * account, so this is the only check that is actually a gate. Every message
 * names its field.
 */
export function badIntake(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

// RFC 5321 caps an address at 254 characters. The bound is checked BEFORE the
// pattern because the pattern backtracks quadratically on a long non-matching
// string, and this runs on unauthenticated form input.
const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Digits, with the punctuation people actually type. Length is checked on the
// digits alone so "+91 98765 43210" and "9876543210" are both accepted.
const PHONE_ALLOWED_RE = /^[\d\s+()-]+$/;

export const trimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function requiredText(label: string, value: unknown, max: number, missing = `${label} is required`): string {
  const text = trimmed(value);
  if (!text) badIntake(missing);
  return cappedText(label, text, max);
}

export function cappedText(label: string, value: unknown, max: number): string {
  const text = trimmed(value);
  if (text.length > max) badIntake(`${label} is too long`);
  return text;
}

export function requiredEmail(value: unknown): string {
  const email = requiredText('Email', value, MAX_EMAIL_LENGTH, 'Email is required').toLowerCase();
  if (!EMAIL_RE.test(email)) badIntake('Enter a valid email address');
  return email;
}

export function requiredPhone(value: unknown): string {
  const phone = requiredText('Phone', value, 30);
  const digits = phone.replaceAll(/\D/g, '');
  if (!PHONE_ALLOWED_RE.test(phone) || digits.length < 7 || digits.length > 15) badIntake('Enter a valid phone number');
  return phone;
}

export interface ComplaintInput {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  description?: string;
}

export const cleanComplaint = (input: ComplaintInput) => ({
  name: requiredText('Name', input.name, 120),
  email: requiredEmail(input.email),
  phone: requiredPhone(input.phone),
  subject: requiredText('Subject', input.subject, 200),
  description: requiredText('Description', input.description, 5000, 'Please describe your grievance'),
});

export interface OfficerInput {
  name?: string;
  designation?: string;
  email?: string;
  phone?: string;
  address?: string;
}

/**
 * The officer as published. Name, email and phone are what the law wants on the
 * page, so a half-filled officer is refused: it would look answered.
 */
export const cleanOfficer = (input: OfficerInput) => ({
  name: requiredText('Name', input.name, 120),
  designation: cappedText('Designation', input.designation, 120),
  email: requiredEmail(input.email),
  phone: requiredPhone(input.phone),
  address: cappedText('Address', input.address, 500),
});
