import { z } from 'zod';
import { nationalPhoneDigits } from '@duncit/utils';
import { AADHAR_PATTERN, PAN_PATTERN, PERSON_NAME_PATTERN } from '../validation/rules';
import { blankBankAccountValues, normalizeBankAccountValues } from '../validation/bankAccount';
import type { BankAccountValues } from '../validation/bankAccount';
import { castHostBankAccount, hostBankAccountSchema } from './host-bank-account';
import { HOST_DOB_RANGE_ERROR, isValidHostDob } from '../../utils/hostDob';
import {
  ID_DOCUMENTS,
  idDocumentProblem,
  idDocumentsOf,
  toIdDocumentsInput,
} from '../../components/id-documents/idDocuments';
import type { IdDocumentKind } from '@duncit/gql-types';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const requiredText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be ${max} characters or fewer`);

const hostFullName = z
  .string()
  .trim()
  .min(1, 'Full name is required')
  .regex(PERSON_NAME_PATTERN, 'Full name can use letters, spaces, apostrophes, periods and hyphens only');

const hostEmail = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(
    z.string().min(1, 'Email is required').max(254).regex(EMAIL_PATTERN, 'Enter a valid email'),
  );

const hostPhone = z
  .string()
  .trim()
  .min(1, 'Phone is required')
  .regex(/^\+?\d{6,15}$/, 'Phone must contain only digits with an optional + prefix');

const hostDob = z
  .string()
  .trim()
  .default('')
  .refine(isValidHostDob, HOST_DOB_RANGE_ERROR);

export const hostStep1Schema = z.object({
  full_name: hostFullName,
  email: hostEmail,
  phone: hostPhone,
  dob: hostDob,
});

const documentUrl = (label: string) =>
  z.string().trim().max(1000, `${label} must be 1000 characters or fewer`).default('');

/** A document number: demanded and checked only while its switch is on. */
const checkDocumentNumber = (
  ctx: z.RefinementCtx,
  path: string,
  { required, value, pattern, missing, invalid }: { required: boolean; value: string; pattern: RegExp; missing: string; invalid: string },
) => {
  if (!required || pattern.test(value)) return;
  ctx.addIssue({ code: 'custom', path: [path], message: value ? invalid : missing });
};

export const hostStep2Schema = z
  .object({
    aadhar_required: z.boolean().default(true),
    aadhar_number: z.string().trim().default(''),
    aadhar_image_url: documentUrl('Aadhaar card image'),
    pan_required: z.boolean().default(true),
    pan_number: z
      .string()
      .trim()
      .default('')
      .transform((value) => value.toUpperCase()),
    pan_image_url: documentUrl('PAN card image'),
    /** Driving Licence, Voter ID, Passport, Electricity Bill: each one listed is switched on. */
    id_documents: z
      .array(
        z.object({
          kind: z.custom<IdDocumentKind>((value) => ID_DOCUMENTS.some((doc) => doc.kind === value)),
          number: z.string(),
          image_url: z.string().trim().max(1000, 'Document image must be 1000 characters or fewer'),
        }),
      )
      .default([]),
    passport_photo_url: requiredText('Passport photo', 1, 1000),
  })
  .superRefine((step, ctx) => {
    checkDocumentNumber(ctx, 'aadhar_number', {
      required: step.aadhar_required,
      value: step.aadhar_number,
      pattern: AADHAR_PATTERN,
      missing: 'Aadhar is required',
      invalid: 'Aadhar must be a 12 digit number',
    });
    checkDocumentNumber(ctx, 'pan_number', {
      required: step.pan_required,
      value: step.pan_number,
      pattern: PAN_PATTERN,
      missing: 'PAN is required',
      invalid: 'PAN must use format ABCDE1234F',
    });
    // The message is the problem code; the form shows its localized text.
    step.id_documents.forEach((doc, index) => {
      const problem = idDocumentProblem(doc);
      if (problem) ctx.addIssue({ code: 'custom', path: ['id_documents', index, 'number'], message: problem });
    });
  });

export const hostStep3Schema = z.object({
  police_verification_required: z.boolean().default(true),
  // Optional at onboarding — a reviewer may approve before the document
  // arrives; the URL is still length-capped when present.
  police_verification_url: z.string().trim().max(1000, 'Police verification must be 1000 characters or fewer').default(''),
  full_address: requiredText('Address', 5, 500),
  bank_account: hostBankAccountSchema,
  tags: z.array(z.string().trim().max(40)).default([]),
});

// zod 4 replaced errorMap with one `error`.
const hostStatus = z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'], {
  error: 'Select a valid status',
});

/** One category a host operates in. Ids drive the save; names + request_no are
 * carried for display (request_no marks a category the host requested). */
export const hostCategorySchema = z.object({
  super_category_id: z.string().trim().min(1),
  category_id: z.string().trim().min(1),
  sub_category_id: z.string().trim().min(1),
  super_category_name: z.string().default(''),
  category_name: z.string().default(''),
  sub_category_name: z.string().default(''),
  request_no: z.string().default(''),
});
export type HostCategoryValue = z.input<typeof hostCategorySchema>;

export const hostEditSchema = z.object({
  step1: hostStep1Schema,
  step2: hostStep2Schema,
  step3: hostStep3Schema,
  status: hostStatus,
  categories: z.array(hostCategorySchema).default([]),
});

export const hostCreateSchema = z.object({
  target_user_id: z.string().trim().min(1, 'Select a user'),
  step1: hostStep1Schema,
  step2: hostStep2Schema,
  step3: hostStep3Schema,
});

export type HostEditValues = z.input<typeof hostEditSchema>;
export type HostCreateValues = z.input<typeof hostCreateSchema>;

const dateOnly = (value?: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : '';

/** Personal details from the host's user account, used where the host's own
 * field is still blank. */
interface HostAccountFallback {
  phone?: string | null;
  dob?: string | null;
  full_address?: string | null;
}

export function hostEditInitialValues(host: any, account?: HostAccountFallback | null): HostEditValues {
  return {
    step1: {
      full_name: host?.full_name ?? '',
      email: host?.email ?? '',
      phone: nationalPhoneDigits(host?.phone || account?.phone || ''),
      dob: dateOnly(host?.dob || account?.dob),
    },
    step2: {
      aadhar_required: host?.aadhar_required ?? true,
      aadhar_number: host?.aadhar_number ?? '',
      aadhar_image_url: host?.aadhar_image_url ?? '',
      pan_required: host?.pan_required ?? true,
      pan_number: host?.pan_number ?? '',
      pan_image_url: host?.pan_image_url ?? '',
      id_documents: idDocumentsOf(host?.id_documents),
      passport_photo_url: host?.passport_photo_url ?? '',
    },
    step3: {
      police_verification_required: host?.police_verification_required ?? true,
      police_verification_url: host?.police_verification_url ?? '',
      full_address: host?.full_address || account?.full_address || '',
      bank_account: normalizeBankAccountValues(host?.bank_account),
      tags: host?.tags ?? [],
    },
    status: host?.status ?? 'APPROVED',
    categories: (host?.host_categories ?? [])
      .filter((c: any) => c?.super_category_id && c?.category_id && c?.sub_category_id)
      .map((c: any) => ({
        super_category_id: String(c.super_category_id),
        category_id: String(c.category_id),
        sub_category_id: String(c.sub_category_id),
        super_category_name: c.super_category_name ?? '',
        category_name: c.category_name ?? '',
        sub_category_name: c.sub_category_name ?? '',
        request_no: c.request_no ?? '',
      })),
  };
}

type HostStepValues = Pick<HostCreateValues, 'step1' | 'step2' | 'step3'>;

const castStep1 = (values: HostStepValues) => hostStep1Schema.parse(values.step1);
/** A number left half-typed behind a switched-off document is not stored. */
const documentNumber = (value: string, pattern: RegExp) => (pattern.test(value) ? value : '');

const castStep2 = (values: HostStepValues) => {
  const step2 = hostStep2Schema.parse(values.step2);
  return {
    ...step2,
    aadhar_number: documentNumber(step2.aadhar_number, AADHAR_PATTERN),
    pan_number: documentNumber(step2.pan_number, PAN_PATTERN),
    id_documents: toIdDocumentsInput(step2.id_documents),
  };
};
const castStep3 = (values: HostStepValues) => {
  const step3 = hostStep3Schema.parse(values.step3);
  return { ...step3, bank_account: castHostBankAccount(step3.bank_account as BankAccountValues) };
};

export function toHostEditVariables(values: HostEditValues) {
  return {
    step1: castStep1(values),
    step2: castStep2(values),
    step3: castStep3(values),
    status: hostStatus.parse(values.status),
    // Server denormalizes names + preserves request_no; send ids only.
    categories: (values.categories ?? []).map((c) => ({
      super_category_id: c.super_category_id,
      category_id: c.category_id,
      sub_category_id: c.sub_category_id,
    })),
  };
}

export const hostCreateInitialValues: HostCreateValues = {
  target_user_id: '',
  step1: { full_name: '', email: '', phone: '', dob: '' },
  step2: {
    aadhar_required: true,
    aadhar_number: '',
    aadhar_image_url: '',
    pan_required: true,
    pan_number: '',
    pan_image_url: '',
    id_documents: [],
    passport_photo_url: '',
  },
  step3: { police_verification_required: true, police_verification_url: '', full_address: '', bank_account: blankBankAccountValues(), tags: [] },
};

export function toHostCreateVariables(values: HostCreateValues, submit: boolean) {
  return {
    target_user_id: values.target_user_id.trim(),
    step1: castStep1(values),
    step2: castStep2(values),
    step3: castStep3(values),
    submit,
  };
}
