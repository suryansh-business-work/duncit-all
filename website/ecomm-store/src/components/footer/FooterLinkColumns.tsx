import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';

import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { useNavigationData } from '../header/navigation';
import { FooterColumn } from './FooterColumn';

/** How many aisles the Shop column lists. */
const MAX_AISLES = 8;

/** The menu aisles, then deals and combos. */
export function ShopColumn() {
  const { t } = useStoreT();
  const { categories } = useNavigationData();
  const aisles = categories.filter((c) => c.show_in_menu).slice(0, MAX_AISLES);
  return (
    <FooterColumn title={t('ecommStore.footer.shop')}>
      {aisles.map((c) => (
        <Link key={c.id} component={RouterLink} to={paths.category(c.slug)}>
          {c.name}
        </Link>
      ))}
      <Link component={RouterLink} to={paths.deals}>
        {t('ecommStore.footer.dealsCombos')}
      </Link>
    </FooterColumn>
  );
}

/** An order, its return, its shipping, and a way to reach the store. */
export function HelpColumn() {
  const { t } = useStoreT();
  return (
    <FooterColumn title={t('ecommStore.footer.help')}>
      <Link component={RouterLink} to={paths.track}>
        {t('ecommStore.menu.trackOrder')}
      </Link>
      <Link component={RouterLink} to={paths.page('returns')}>
        {t('ecommStore.footer.returnsRefunds')}
      </Link>
      <Link component={RouterLink} to={paths.page('shipping')}>
        {t('ecommStore.footer.shippingPolicy')}
      </Link>
      <Link component={RouterLink} to={paths.contact}>
        {t('ecommStore.footer.contactUs')}
      </Link>
    </FooterColumn>
  );
}

/** What else Duncit offers a pet parent, and their account. */
export function DuncitColumn() {
  const { t } = useStoreT();
  return (
    <FooterColumn title={t('ecommStore.footer.duncit')}>
      <Link component={RouterLink} to={paths.petPods}>
        {t('ecommStore.pods.title')}
      </Link>
      <Link component={RouterLink} to={paths.breeds}>
        {t('ecommStore.menu.breeds')}
      </Link>
      <Link component={RouterLink} to={paths.blog}>
        {t('ecommStore.blog.title')}
      </Link>
      <Link component={RouterLink} to={paths.account}>
        {t('ecommStore.footer.myAccount')}
      </Link>
    </FooterColumn>
  );
}
