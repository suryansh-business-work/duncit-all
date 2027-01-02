import { UserDataNotLoadedDialog, useUserData } from '@duncit/user-context';
import { useTranslation } from '../i18n/useTranslation';

/**
 * The shared "User data not loaded" dialog, mounted inside mWeb's theme and
 * locale providers. `UserProvider` sits above both, so the copy it mounts itself
 * renders in MUI's default blue, light even in dark mode, and in English.
 */
export default function SessionFailureDialog() {
  const { t } = useTranslation();
  const { hasLoadFailure, error, reloadApp, logout } = useUserData();
  return (
    <UserDataNotLoadedDialog
      open={hasLoadFailure}
      errorMessage={error?.message}
      onReload={reloadApp}
      onLogout={logout}
      t={t}
    />
  );
}
