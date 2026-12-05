import { z } from 'zod';
import { isEmailAddress, MAX_EMAIL_LENGTH } from '@utils/email';
// The server twin of isHostname in @duncit/regex (server/src imports no @duncit/* package).
import { isCmsDomain } from '@modules/content/cms/cms.constants';
import type { SearchableKind } from './googleDrive.files';

/**
 * What every Drive manager call accepts, checked before Google is asked. The
 * GraphQL schema and the MCP tools derived from it run these same rules. A
 * failed check lists messages only, so each one names its own field.
 */

const MAX_NAME = 255;
const MAX_REF = 2048;
const MAX_TEXT = 200;
const MAX_MESSAGE = 1000;
const MAX_DOMAIN = 253;
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 50;

const optionalText = (field: string, max: number) =>
  z.string().trim().max(max, `${field} can be at most ${max} characters.`).optional().nullable();

/** A pasted link or a bare id; the service turns it into the id. */
export const itemRef = z
  .string({ message: 'Give a Google Drive link or id.' })
  .trim()
  .min(1, 'Give a Google Drive link or id.')
  .max(MAX_REF, `A Google Drive link can be at most ${MAX_REF} characters.`);

export const itemName = z
  .string({ message: 'Give a name.' })
  .trim()
  .min(1, 'A name cannot be empty.')
  .max(MAX_NAME, `A name can be at most ${MAX_NAME} characters.`);

const SEARCH_KINDS = [
  'FOLDER',
  'VIDEO',
  'IMAGE',
  'AUDIO',
  'PDF',
  'DOCUMENT',
  'SPREADSHEET',
  'PRESENTATION',
] as const satisfies readonly SearchableKind[];

const pageSize = z
  .number()
  .int(`page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
  .min(1, `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
  .max(MAX_PAGE_SIZE, `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`);

export const searchSchema = z.object({
  text: optionalText('text', MAX_TEXT),
  name: optionalText('name', MAX_TEXT),
  kind: z.enum(SEARCH_KINDS, { message: 'kind OTHER cannot be searched for; leave kind out instead.' }).optional().nullable(),
  folder: itemRef.optional().nullable(),
  shared_drive_id: optionalText('shared_drive_id', MAX_REF),
  starred: z.boolean().optional().nullable(),
  in_trash: z.boolean().optional().nullable(),
  modified_after: z.iso
    .datetime({ offset: true, message: 'modified_after must be an ISO 8601 date and time.' })
    .optional()
    .nullable(),
  page_size: pageSize.optional().nullable(),
  page_token: optionalText('page_token', MAX_REF),
});
export type DriveSearchInput = z.infer<typeof searchSchema>;

export const SHARE_TYPES = ['USER', 'GROUP', 'DOMAIN', 'ANYONE'] as const;
export const SHARE_ROLES = ['READER', 'COMMENTER', 'WRITER'] as const;

export const shareSchema = z
  .object({
    file: itemRef,
    type: z.enum(SHARE_TYPES, { message: 'type must be USER, GROUP, DOMAIN or ANYONE.' }),
    role: z.enum(SHARE_ROLES, { message: 'role must be READER, COMMENTER or WRITER.' }),
    email: optionalText('email', MAX_EMAIL_LENGTH),
    domain: optionalText('domain', MAX_DOMAIN),
    notify: z.boolean().optional().nullable(),
    message: optionalText('message', MAX_MESSAGE),
  })
  .superRefine((input, ctx) => {
    const needsEmail = input.type === 'USER' || input.type === 'GROUP';
    if (needsEmail && !isEmailAddress(input.email ?? '')) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: 'Give the email address to share with.' });
    }
    if (input.type === 'DOMAIN' && !isCmsDomain(input.domain ?? '')) {
      ctx.addIssue({ code: 'custom', path: ['domain'], message: 'Give the domain to share with, such as duncit.com.' });
    }
    // Anyone holding the link could change or delete it: never offered.
    if (input.type === 'ANYONE' && input.role === 'WRITER') {
      ctx.addIssue({ code: 'custom', path: ['role'], message: 'Anyone with the link can only view or comment.' });
    }
  });
export type DriveShareInput = z.infer<typeof shareSchema>;
