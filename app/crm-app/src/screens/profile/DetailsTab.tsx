import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import type { MyProfileState } from '@/features/profile/useMyProfile';
import { useTranslation } from '@/hooks/useTranslation';
import { useAuthStore } from '@/stores/auth.store';
import { AboutCard } from './AboutCard';
import { LanguageCard } from './LanguageCard';
import { RolesCard } from './RolesCard';
import { VisibilityCard } from './VisibilityCard';

interface Props {
  mine: MyProfileState;
  name: string;
}

const NO_ROLES: string[] = [];

/** The Profile tab: about (photo, name, bio, links), privacy, language, roles. */
export function DetailsTab({ mine, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const sessionRoles = useAuthStore((s) => s.user?.roles ?? NO_ROLES);
  const { profile } = mine;
  return (
    <>
      {profile ? (
        <>
          <AboutCard profile={profile} name={name} onSave={mine.save} />
          <VisibilityCard
            isPrivate={profile.profile_visibility === 'PRIVATE'}
            onChange={mine.setPrivate}
          />
        </>
      ) : (
        <StateView
          loading={mine.loading}
          error={mine.error ? t('shell.profile.details.loadFailed') : null}
          onRetry={() =>
            fireAndForget(mine.refetch(), logs.crmApp, 'crm-app/DetailsTab', 'refetch')
          }
          rows={2}
        />
      )}
      <LanguageCard />
      <RolesCard roles={profile?.roles ?? sessionRoles} />
    </>
  );
}
