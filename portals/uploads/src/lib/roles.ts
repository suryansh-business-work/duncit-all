import { SUPER_ROLE } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { writerRoles } from '../config/app-config';

/** Whether these roles may change files and settings (SUPER_ADMIN or UPLOADS_MANAGER). */
export function isWriterRoles(roles: readonly string[] | null | undefined): boolean {
  return (roles ?? []).some((role) => writerRoles.includes(role));
}

/**
 * Whether the signed-in person sees the write actions — delete, rescan, import,
 * settings saves. UI only: every write is checked on the server.
 */
export function useCanManageUploads(): boolean {
  const { user } = useUserData();
  return isWriterRoles(user?.roles);
}

/** Whether the signed-in person is a SUPER_ADMIN — the only role the ImageKit backfill runs for. */
export function useIsSuperAdmin(): boolean {
  const { user } = useUserData();
  return (user?.roles ?? []).includes(SUPER_ROLE);
}
