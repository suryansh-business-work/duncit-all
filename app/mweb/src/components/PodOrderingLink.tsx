import { Link } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { useTranslation } from '../i18n/useTranslation';

/** Beside every pod, search and Pod Shop list: what decides its order. RN twin: PodOrderingLink. */
export default function PodOrderingLink() {
  const { t } = useTranslation();
  return (
    <Link
      component={RouterLink}
      to="/how-pods-are-ordered"
      data-testid="pod-ordering-link"
      variant="body2"
      sx={{ alignSelf: 'flex-start', display: 'inline-block', py: 0.5 }}
    >
      {t('mweb.podOrdering.title')}
    </Link>
  );
}
