import { Link } from '@mui/material';
import TravelExploreRoundedIcon from '@mui/icons-material/TravelExploreRounded';

import { mainSiteUrl } from '../../config/env';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/**
 * The way from the store's header to the search of every Duncit website; the
 * store's own search box stays for products. It sits at the end of the desktop
 * nav row and under the product search in the phone menu.
 */
export function DuncitSearchLink({ placement }: Readonly<{ placement: 'row' | 'menu' }>) {
  const { t } = useStoreT();
  return (
    <Link
      href={`${mainSiteUrl()}/search`}
      underline="hover"
      sx={{
        display: 'inline-flex',
        flexShrink: 0,
        alignItems: 'center',
        gap: 1,
        minHeight: 44,
        fontWeight: 700,
        whiteSpace: 'nowrap',
        ...(placement === 'row' ? { color: T.ink } : { mt: 1 }),
      }}
    >
      <TravelExploreRoundedIcon fontSize="small" />
      {t('ecommStore.header.duncitSearch')}
    </Link>
  );
}
