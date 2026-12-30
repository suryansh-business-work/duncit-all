import { Divider } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

/** "OR", between the form and the provider buttons. */
export default function OrDivider() {
  const { t } = useTranslation();
  return <Divider>{t('mweb.auth.or')}</Divider>;
}
