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

const kindSchema = z.enum(SEARCH_KINDS, { message: 'kind OTHER cannot be searched for; leave kind out instead.' }).optional().nullable();

const pageSize = z
  .number()
  .int(`page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
  .min(1, `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
  .max(MAX_PAGE_SIZE, `page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`);

/** Where a search looks: everywhere (the default), the identity's own My Drive top level, or what others shared with it. */
export const SEARCH_SCOPES = ['ALL', 'MY_DRIVE', 'SHARED_WITH_ME'] as const;
export type DriveSearchScope = (typeof SEARCH_SCOPES)[number];

export const searchSchema = z.object({
  text: optionalText('text', MAX_TEXT),
  name: optionalText('name', MAX_TEXT),
  kind: kindSchema,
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
  scope: z.enum(SEARCH_SCOPES, { message: 'scope must be ALL, MY_DRIVE or SHARED_WITH_ME.' }).optional().nullable(),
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

const intIn = (field: string, min: number, max: number) =>
  z
    .number()
    .int(`${field} must be a whole number from ${min} to ${max}.`)
    .min(min, `${field} must be a whole number from ${min} to ${max}.`)
    .max(max, `${field} must be a whole number from ${min} to ${max}.`);

export const TREE_LIMITS = { files: 1000, defaultFiles: 200, depth: 20, defaultDepth: 10, cursor: 120_000 } as const;

export const treeSchema = z.object({
  folder: itemRef,
  kind: kindSchema,
  max_files: intIn('max_files', 1, TREE_LIMITS.files).optional().nullable(),
  max_depth: intIn('max_depth', 1, TREE_LIMITS.depth).optional().nullable(),
  include_folders: z.boolean().optional().nullable(),
  cursor: z.string().max(TREE_LIMITS.cursor, 'cursor is too long; leave it out to start again.').optional().nullable(),
});
export type DriveTreeInput = z.infer<typeof treeSchema>;

/** What a stats or duplicates run reads: one folder tree, one Shared Drive, or everything the identity can see. */
export const scanSchema = z
  .object({
    folder: itemRef.optional().nullable(),
    shared_drive_id: optionalText('shared_drive_id', MAX_REF),
    kind: kindSchema,
  })
  .refine((input) => !(input.folder && input.shared_drive_id), { message: 'Give folder or shared_drive_id, not both.' });
export type DriveScanInput = z.infer<typeof scanSchema>;

export const DUPLICATE_LIMITS = { groups: 200, defaultGroups: 50 } as const;
export const maxGroupsSchema = intIn('max_groups', 1, DUPLICATE_LIMITS.groups).optional().nullable();

export const uploadSchema = z.object({
  url: z
    .string({ message: 'url: give the public https link of the file.' })
    .trim()
    .min(1, 'url: give the public https link of the file.')
    .max(MAX_REF, `url can be at most ${MAX_REF} characters.`),
  folder: itemRef,
  name: itemName.optional().nullable(),
  description: optionalText('description', MAX_MESSAGE),
});
export type DriveUploadInput = z.infer<typeof uploadSchema>;

/** Kinds a Drive file can be filed under in the Media Library (server mediaAsset.types MEDIA_ASSET_KINDS). */
const LIBRARY_KINDS = ['LOGO', 'BACKGROUND', 'PHOTO', 'STICKER', 'VIDEO', 'AUDIO'] as const;
const LIBRARY_STORES = ['AUTO', 'IMAGEKIT', 'VPS'] as const;
export const IMPORT_LIMIT = 10;

export const importSchema = z.object({
  files: z
    .array(itemRef, { message: 'files: give the Google Drive files to import.' })
    .min(1, 'files: give at least one Google Drive file.')
    .max(IMPORT_LIMIT, `files: at most ${IMPORT_LIMIT} files at a time.`),
  folder_id: optionalText('folder_id', 64),
  kind: z.enum(LIBRARY_KINDS, { message: 'kind must be LOGO, BACKGROUND, PHOTO, STICKER, VIDEO or AUDIO.' }).optional().nullable(),
  storage: z.enum(LIBRARY_STORES, { message: 'storage must be AUTO, IMAGEKIT or VPS.' }).optional().nullable(),
});
export type DriveImportInput = z.infer<typeof importSchema>;

export const accountRef = z.string({ message: 'account: give an account id, or SERVICE_ACCOUNT.' }).trim().min(1, 'account: give an account id, or SERVICE_ACCOUNT.').max(64, 'account is too long.');
export const loginHint = optionalText('login_hint', MAX_EMAIL_LENGTH);
