import { useMutation } from '@apollo/client/react';
import { MenuItem, Select, Tooltip } from '@mui/material';
import type { AppBuildApp, MobileAppPlatform, MobileAvailability } from '@duncit/gql-types';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { SET_MOBILE_AVAILABILITY } from '../queries';

const OPTIONS: { value: MobileAvailability; key: string }[] = [
  { value: 'INDIA', key: 'techMobile.availabilityIndia' },
  { value: 'GLOBAL', key: 'techMobile.availabilityGlobal' },
];

interface Props {
  app: AppBuildApp;
  platform: MobileAppPlatform;
}

/** Where this application is sold. The App Store follows it on every release; Google Play's countries are compared with it. */
export default function AvailabilitySelect({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const [save, { loading }] = useMutation(SET_MOBILE_AVAILABILITY);
  const ios = platform.platform === 'IOS';

  const onChange = async (availability: MobileAvailability) => {
    try {
      await save({ variables: { app, platform: platform.platform, availability } });
      notifySuccess(t('techMobile.availabilitySaved'));
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };

  return (
    <Tooltip title={ios ? t('techMobile.availabilityHintIos') : t('techMobile.availabilityHintAndroid')}>
      <Select
        size="small"
        value={platform.availability}
        disabled={loading}
        onChange={(event) => onChange(event.target.value as MobileAvailability)}
        inputProps={{ 'aria-label': t('techMobile.availability'), 'data-testid': `availability-${platform.platform.toLowerCase()}` }}
        sx={{ minWidth: 140 }}
      >
        {OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {t(option.key)}
          </MenuItem>
        ))}
      </Select>
    </Tooltip>
  );
}
