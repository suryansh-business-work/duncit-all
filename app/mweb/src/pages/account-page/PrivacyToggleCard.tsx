import { gql } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { CircularProgress, Switch } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SettingsRow from './SettingsRow';
import { testIdProps } from '../../utils/testIdProps';
import { useTranslation } from '../../i18n/useTranslation';

const SET_VISIBILITY = gql`
  mutation SetMyProfileVisibility($visibility: ProfileVisibility!) {
    updateMyProfileVisibility(visibility: $visibility) {
      user_id
      profile_visibility
    }
  }
`;

interface Props {
  visibility?: string | null;
  onChanged: () => void;
}

/** Account privacy: a private profile hides its posts and status from people
 * who don't follow you (like Instagram). Name and avatar stay visible. */
export default function PrivacyToggleCard({ visibility, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [setVisibility, { loading }] = useMutation<any>(SET_VISIBILITY);
  const isPrivate = visibility === 'PRIVATE';

  const onToggle = async (next: boolean) => {
    try {
      await setVisibility({ variables: { visibility: next ? 'PRIVATE' : 'PUBLIC' } });
      onChanged();
    } catch {
      /* keep the previous state on failure */
    }
  };

  return (
    <SettingsRow
      testId="privacy-card"
      icon={<LockOutlinedIcon />}
      title={t('mweb.account.privateProfile')}
      subtitle={t('mweb.account.privateProfileHint')}
      right={
        loading ? (
          <CircularProgress size={22} aria-label={t('mweb.a11y.loading')} />
        ) : (
          <Switch
            data-testid="privacy-switch"
            checked={isPrivate}
            onChange={(event) => {
              onToggle(event.target.checked).catch(() => undefined);
            }}
            slotProps={{
              input: {
                'aria-label': t('mweb.account.togglePrivateAccount'),
                ...testIdProps('privacy-switch-input'),
              },
            }}
          />
        )
      }
    />
  );
}
