import { useMutation } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { UPDATE_SOCIAL_FOLLOWER_SETTINGS, type SocialFollowerSettings } from '../queries';
import { FollowerSettingsForm } from './follower-settings-form';

interface Props {
  settings: SocialFollowerSettings;
  /** Everyone who works the DMs reads them; only a manager saves, and the server refuses anyone else. */
  canEdit: boolean;
  onSaved: () => void;
}

export default function SettingsTab({ settings, canEdit, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [saveMut] = useMutation<{ updateSocialFollowerSettings: SocialFollowerSettings }>(UPDATE_SOCIAL_FOLLOWER_SETTINGS);

  const save = async (input: SocialFollowerSettings) => {
    try {
      await saveMut({ variables: { input } });
      notify(t('marketing.followers.saved'), 'success');
      onSaved();
    } catch (error_) {
      notify(parseApiError(error_), 'error');
    }
  };

  // Saved values come back with the page's own query; a fresh form starts clean from them.
  return <FollowerSettingsForm key={JSON.stringify(settings)} settings={settings} canEdit={canEdit} onSubmit={save} />;
}
