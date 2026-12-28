import { Box, Link, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { NewTabHint } from '../../components/footer/NewTabHint';
import { POLICY_LINKS } from '../../components/footer/policyLinks';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';

/** What placing the order agrees to, each policy a tab away so the checkout stays as it is. */
export function TermsNote() {
  const { t } = useStoreT();
  const { checkout_policies: policies } = useStoreSettings();
  if (policies.length === 0) return null;
  const nameOf = (slug: string) => {
    const known = POLICY_LINKS.find((link) => link.slug === slug);
    return known ? t(known.labelKey) : slug;
  };
  return (
    <Box data-testid="checkout-terms">
      <Typography component="p">{t('ecommStore.checkout.agreeTo')}</Typography>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'flex', flexWrap: 'wrap', columnGap: '16px' }}>
        {policies.map((policy) => (
          <li key={policy.slug}>
            <Link href={paths.page(policy.slug)} target="_blank" rel="noopener">
              {policy.title || nameOf(policy.slug)}
              <NewTabHint />
            </Link>
          </li>
        ))}
      </Box>
    </Box>
  );
}
