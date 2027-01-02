import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { StoreLogo } from '../StoreLogo';

/** The logo, which leads home. */
export function HomeLink({ height }: Readonly<{ height: number }>) {
  const { t } = useStoreT();
  const { store_name: storeName } = useStoreSettings();
  return (
    <Link component={RouterLink} to={paths.home} aria-label={t('ecommStore.header.home', { vars: { name: storeName } })} sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', minHeight: 44 }}>
      <StoreLogo height={height} />
    </Link>
  );
}
