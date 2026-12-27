import { Box, Stack, Typography } from '@mui/material';

import { StoreImage } from '../../../components/StoreImage';
import { useMoney } from '../../../lib/money';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { CONTENT_SX, FULL_BLEED_SX } from '../../../theme/layout';
import { STORE_TOKENS as T, tintAt } from '../../../theme/tokens';
import { CtaPill, PHONE_WIDE_SX } from './CtaPill';
import type { SectionProps } from './types';

/** How many facts sit in one row under the words. */
const MAX_FACTS = 4;

/**
 * PRODUCT_FEATURE: one product in the spotlight on a full-width sand band. The
 * photo, price and link are the product's own; the words are the section's and
 * its facts ("30%" over "protein") are the operator's items.
 */
export function ProductFeatureSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const money = useMoney();
  const product = section.products[0];
  if (!product) return null;
  const title = section.title || product.title;
  const facts = section.items.slice(0, MAX_FACTS);
  return (
    <Box component="section" aria-label={title} sx={{ ...FULL_BLEED_SX, bgcolor: T.brandTint }}>
      <Box
        sx={{
          ...CONTENT_SX,
          display: 'grid',
          alignItems: 'center',
          gap: { xs: '32px', md: '64px' },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
          pt: { xs: '28px', md: '64px' },
          pb: { xs: '44px', md: '64px' },
        }}
      >
        <Box sx={{ justifySelf: 'center', width: '100%', maxWidth: { xs: 300, md: 460 }, bgcolor: tintAt(0), borderRadius: `${T.radius.card}px`, px: { xs: '30px', md: '47px' }, py: { xs: '17px', md: '26px' } }}>
          <StoreImage src={product.image_url} alt={product.title} width={366} height={488} sx={{ objectFit: 'contain' }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h2" sx={{ fontSize: { xs: '2.125rem', md: '3.5rem' } }}>
            {title}
          </Typography>
          {section.subtitle ? <Typography sx={{ mt: '20px', maxWidth: '30em', color: T.muted, fontSize: { xs: '1.0625rem', md: '1.1875rem' } }}>{section.subtitle}</Typography> : null}
          {facts.length > 0 ? (
            <Stack component="ul" direction="row" sx={{ listStyle: 'none', p: 0, m: 0, mt: '32px', flexWrap: 'wrap', gap: { xs: '16px 24px', md: '16px 40px' }, justifyContent: { xs: 'space-between', md: 'flex-start' } }}>
              {facts.map((fact) => (
                <li key={fact.id}>
                  <Typography component="span" sx={{ display: 'block', typography: 'h2', fontSize: { xs: '2rem', md: '2.5rem' }, lineHeight: 1.1 }}>
                    {fact.title}
                  </Typography>
                  <Typography component="span" sx={{ color: T.muted, fontSize: { xs: '0.875rem', md: '1rem' } }}>
                    {fact.subtitle}
                  </Typography>
                </li>
              ))}
            </Stack>
          ) : null}
          <Stack direction={{ xs: 'column', md: 'row' }} sx={{ alignItems: { md: 'center' }, gap: { xs: '16px', md: '24px' }, mt: '32px' }}>
            <Typography sx={{ fontWeight: 600, fontSize: '1.875rem', lineHeight: 1.5 }}>{product.has_variants ? t('ecommStore.price.from', { vars: { price: money(product.price) } }) : money(product.price)}</Typography>
            <CtaPill label={t('ecommStore.home.seeProduct')} link={paths.product(product.slug)} sx={PHONE_WIDE_SX} />
          </Stack>
        </Box>
      </Box>
    </Box>
  );
}
