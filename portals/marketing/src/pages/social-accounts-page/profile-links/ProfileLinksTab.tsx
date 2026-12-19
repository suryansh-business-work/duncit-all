import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ProfileLinksForm, type ProfileLinkRowValues } from '../profile-links-form';
import { BRAND_SOCIAL_LINK_SETTINGS, SAVE_BRAND_SOCIAL_LINKS, type ProfileLinkSettings } from './profileLinks.queries';

/**
 * Marketing → Social → Profile Links: the one place Duncit's own social pages
 * are kept. Everyone in Marketing reads them; the server decides who may save
 * (can_edit), so the form follows it rather than guessing from roles.
 */
export default function ProfileLinksTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error } = useQuery<{ brandSocialLinkSettings: ProfileLinkSettings }>(BRAND_SOCIAL_LINK_SETTINGS, {
    fetchPolicy: 'cache-and-network',
  });
  const [saveMut] = useMutation<{ saveBrandSocialLinks: ProfileLinkSettings }>(SAVE_BRAND_SOCIAL_LINKS);
  const settings = data?.brandSocialLinkSettings;

  const save = async (links: ProfileLinkRowValues[]) => {
    try {
      await saveMut({ variables: { links }, refetchQueries: ['BrandSocialLinkSettings'], awaitRefetchQueries: true });
      notify(t('marketing.profileLinks.saved'), 'success');
    } catch (error_) {
      notify(parseApiError(error_), 'error');
    }
  };

  return (
    <Stack spacing={2} data-testid="profile-links-tab">
      {loading && !settings && <LinearProgress />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {settings && (
        <ProfileLinksForm
          // Saved values come back through the refetch; a fresh form starts clean from them.
          key={JSON.stringify(settings)}
          links={settings.links}
          lastSaved={settings.updated_at ? formatDateTime(settings.updated_at) : null}
          canEdit={settings.can_edit}
          onSubmit={save}
        />
      )}
    </Stack>
  );
}
