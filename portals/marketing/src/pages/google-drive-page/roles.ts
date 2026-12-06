/**
 * Who may do what on the Google Drive page — the server's own role lists
 * (googleDrive.resolver.ts). Hiding a button here is a courtesy; the server
 * refuses regardless.
 */
const READ_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'AI_MANAGER']);
/** Connect, disconnect and pick the account; share, unshare. */
const MANAGE_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'AI_MANAGER']);
/** Copy a Drive file into the Media Library. */
const IMPORT_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR']);

const any = (roles: readonly string[] | null | undefined, allowed: ReadonlySet<string>): boolean => (roles ?? []).some((role) => allowed.has(role));

export interface DrivePowers {
  read: boolean;
  manage: boolean;
  import: boolean;
}

export const drivePowers = (roles: readonly string[] | null | undefined): DrivePowers => ({
  read: any(roles, READ_ROLES),
  manage: any(roles, MANAGE_ROLES),
  import: any(roles, IMPORT_ROLES),
});
