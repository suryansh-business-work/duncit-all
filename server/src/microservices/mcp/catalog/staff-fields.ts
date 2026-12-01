import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { USER_DIRECTORY_ROLES } from '@modules/access/user/user.constants';

/**
 * Plain fields whose own resolver answers staff only and throws for everyone
 * else. Selecting one of them for a member fails the whole tool: the field is
 * non-null, so the refusal empties the object it sits on — after a write has
 * already run. Every tool that returns a `User` ("my profile", "update my
 * profile") failed that way for members.
 *
 * Each is selected behind `@include(if: $mcp_staff_fields)`, and the pipeline
 * turns that on only for a caller who holds one of the roles, so a console
 * still reads them and nobody else asks for them.
 *
 * staff-fields.unit.test.ts fails when a role-guarded leaf resolver is added to
 * an object type without being listed here.
 */
export const STAFF_FIELDS: ReadonlySet<string> = new Set([
  'User.data_issues',
  'User.last_active_on',
  'User.last_activity_at',
  'User.platforms_used',
]);

/** The operation variable that switches the staff fields on. */
export const STAFF_FIELDS_VARIABLE = 'mcp_staff_fields';

/** What follows the field's name in a selection: the directive, or nothing. */
export const staffFieldDirective = (typeName: string, fieldName: string): string =>
  STAFF_FIELDS.has(`${typeName}.${fieldName}`) ? ` @include(if: $${STAFF_FIELDS_VARIABLE})` : '';

/** Whether this caller's own console reads the staff fields. */
export const readsStaffFields = (user: AuthUser): boolean => hasRole(user, USER_DIRECTORY_ROLES);
