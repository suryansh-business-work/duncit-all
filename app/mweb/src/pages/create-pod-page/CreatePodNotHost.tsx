import { useNavigate } from 'react-router';
import StorefrontIcon from '@mui/icons-material/Storefront';
import EmptyState from '../../components/EmptyState';
import { useTranslation } from '../../i18n/useTranslation';

/** Create Pod for someone who is not a host yet: what is missing, and the way to become one. */
export default function CreatePodNotHost() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <EmptyState
      testId="create-pod-not-host"
      icon={<StorefrontIcon />}
      title={t('mweb.createPod.hostRequired')}
      actionLabel={t('mweb.createPod.becomeHost')}
      actionTestId="create-pod-become-host"
      onAction={() => navigate('/become-host')}
    />
  );
}
