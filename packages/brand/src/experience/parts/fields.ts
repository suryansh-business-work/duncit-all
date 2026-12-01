import { isEmail, isInstagramHandle, isPhoneIntl, toDigits } from '@duncit/regex';
import type { ExperienceWord } from '../copy';
import { texts } from '../values';
import type { WxValues } from '../types';

/** What the form asks, and the rule each answer is held to: the same the server holds it to (wxCampaign.leads.ts). */

export type FieldName = 'name' | 'email' | 'phone' | 'city' | 'address' | 'organisation' | 'instagram' | 'message';

export interface FieldDef {
  name: FieldName;
  label: ExperienceWord;
  /** The name this answer goes by in `form_fields`; the name itself is always asked. */
  asked: string;
  type: 'text' | 'email' | 'tel' | 'textarea';
  autocomplete: string;
  max: number;
}

const FIELDS: readonly FieldDef[] = [
  { name: 'name', label: 'formName', asked: '', type: 'text', autocomplete: 'name', max: 120 },
  { name: 'email', label: 'formEmail', asked: 'EMAIL', type: 'email', autocomplete: 'email', max: 160 },
  { name: 'phone', label: 'formPhone', asked: 'PHONE', type: 'tel', autocomplete: 'tel', max: 20 },
  { name: 'city', label: 'formCity', asked: 'CITY', type: 'text', autocomplete: 'address-level2', max: 80 },
  { name: 'address', label: 'formAddress', asked: 'ADDRESS', type: 'text', autocomplete: 'street-address', max: 300 },
  { name: 'organisation', label: 'formOrganisation', asked: 'ORGANISATION', type: 'text', autocomplete: 'organization', max: 120 },
  { name: 'instagram', label: 'formInstagram', asked: 'INSTAGRAM', type: 'text', autocomplete: 'off', max: 31 },
  { name: 'message', label: 'formMessage', asked: 'MESSAGE', type: 'textarea', autocomplete: 'off', max: 2000 },
];

/** The fields a form has, in the order they are asked. */
export function fieldsOf(values: WxValues): FieldDef[] {
  const asked = texts(values, 'form_fields');
  return FIELDS.filter((field) => field.asked === '' || asked.includes(field.asked));
}

/** Nice to have: an empty answer is fine. Everything else a form asks must be answered. */
const OPTIONAL: ReadonlySet<FieldName> = new Set(['organisation', 'instagram', 'message']);

export const isRequired = (name: FieldName): boolean => !OPTIONAL.has(name);

export type Answers = Partial<Record<FieldName, string>>;
export type AnswerErrors = Partial<Record<FieldName, ExperienceWord>>;

/** An answer as it is sent: a phone number keeps its digits and its +, a handle loses its @. */
export function clean(name: FieldName, raw: string): string {
  const value = raw.trim();
  if (name === 'phone' && value !== '') return `${value.startsWith('+') ? '+' : ''}${toDigits(value)}`;
  return name === 'instagram' && value.startsWith('@') ? value.slice(1) : value;
}

const MIN_NAME = 2;
const MIN_PHONE_DIGITS = 8;

const isPhone = (value: string): boolean => {
  const digits = toDigits(value);
  return isPhoneIntl(digits) && digits.length >= MIN_PHONE_DIGITS;
};

const RULES: Partial<Record<FieldName, { holds: (value: string) => boolean; error: ExperienceWord }>> = {
  name: { holds: (value) => value.length >= MIN_NAME, error: 'formNameRequired' },
  email: { holds: isEmail, error: 'formEmailInvalid' },
  phone: { holds: isPhone, error: 'formPhoneInvalid' },
  instagram: { holds: isInstagramHandle, error: 'formInstagramInvalid' },
};

function errorOf(name: FieldName, value: string): ExperienceWord | null {
  const rule = RULES[name];
  if (value === '') {
    if (!isRequired(name)) return null;
    return name === 'name' ? 'formNameRequired' : 'formRequired';
  }
  return rule && !rule.holds(value) ? rule.error : null;
}

/** What is wrong with the answers, field by field; empty when nothing is. */
export function checkAnswers(values: WxValues, answers: Answers): AnswerErrors {
  const errors: AnswerErrors = {};
  for (const { name } of fieldsOf(values)) {
    const error = errorOf(name, answers[name] ?? '');
    if (error) errors[name] = error;
  }
  return errors;
}
