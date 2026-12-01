/**
 * A staff account's roles, in words, and the consoles each one opens: the
 * header's role info and Profile › Access roles in every console, and Profile
 * in the Duncit CRM app.
 */

/** What of a console's directory entry the role list needs. */
export interface PortalRoleAccess {
  has_access: boolean;
  /** Roles that open this console; SUPER_ADMIN opens every one. */
  required_roles: readonly string[];
}

export interface RolePortals<P extends PortalRoleAccess> {
  role: string;
  portals: P[];
}

/** `FINANCE_MANAGER` → `FINANCE MANAGER`, the casing the role lists use. */
export const roleLabel = (role: string): string => role.replaceAll('_', ' ');

/** `FINANCE_MANAGER` → `Finance Manager`, as the profile's role chips read. */
export const roleTitle = (role: string): string =>
  role
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

/** The account menu's one-line role summary: the first role, then how many more there are. */
export const roleSummary = (roles: readonly string[] | undefined): string => {
  const [first, ...rest] = (roles ?? []).map(roleLabel);
  if (first === undefined) return '';
  return rest.length ? `${first} +${rest.length}` : first;
};

/**
 * Each of the user's roles with the consoles it opens. The server owns the
 * role to console map (`required_roles`), so this never restates it;
 * SUPER_ADMIN is the one role the server lets through every console.
 */
export const portalsByRole = <P extends PortalRoleAccess>(
  roles: readonly string[],
  portals: readonly P[],
): RolePortals<P>[] =>
  roles.map((role) => ({
    role,
    portals: portals.filter(
      (portal) =>
        portal.has_access && (role === 'SUPER_ADMIN' || portal.required_roles.includes(role)),
    ),
  }));
