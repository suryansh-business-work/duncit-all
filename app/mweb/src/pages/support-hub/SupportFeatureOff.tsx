import { Alert } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Shown in place of a Support feature that Tech › Feature Flags has switched
 * off, so a deep link never offers a form the server would refuse.
 */
export default function SupportFeatureOff() {
  const { t } = useTranslation();
  return (
    <Alert data-testid="support-feature-off" severity="info" role="status">
      {t('mweb.support.featureOff')}
    </Alert>
  );
}
