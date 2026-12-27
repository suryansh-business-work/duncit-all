import { Box, Stack, Typography } from '@mui/material';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';

import { DisclosureRow } from '../../components/DisclosureRow';
import { FactRow } from '../../components/FactRow';
import { RichHtml } from '../../components/RichHtml';
import type { StoreProduct } from '../../graphql/product';
import { useStoreT } from '../../i18n';
import { SPLIT_SX } from '../../theme/layout';
import { splitFacts } from './productFacts';
import { StatedFacts } from './StatedFacts';

const plainText = (text: string) => <Typography sx={{ whiteSpace: 'pre-line' }}>{text}</Typography>;

/**
 * What the product is made of and for: its description as fact rows and prose,
 * its highlights, then ingredients, feeding guide, care and specifications to open.
 */
export function ProductDetails({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useStoreT();
  const { facts, prose } = splitFacts(product.description);
  const specs = [...product.specifications, ...product.facets.map((f) => ({ label: f.name, value: f.values.join(', ') }))];
  // Operators often paste one text into both fields; it reads once.
  const ingredients = product.ingredients.trim() === product.description.trim() ? '' : product.ingredients;
  const title = product.ingredients ? t('ecommStore.product.whatsInIt') : t('ecommStore.product.details');
  return (
    <Box component="section" aria-label={title} sx={SPLIT_SX}>
      <Typography variant="h2" sx={{ fontSize: { xs: '1.875rem', md: '2.25rem' } }}>
        {title}
      </Typography>
      <Box>
        {facts.length > 0 ? (
          <Box component="dl" sx={{ m: 0 }}>
            {facts.map((fact) => (
              <FactRow key={fact.name} name={fact.name} text={fact.text} />
            ))}
          </Box>
        ) : null}
        {prose ? <Box sx={{ pb: '24px', maxWidth: '44em' }}>{plainText(prose)}</Box> : null}
        {product.highlights.length > 0 ? (
          <Stack component="ul" spacing="8px" sx={{ listStyle: 'none', p: 0, m: 0, pb: '24px' }}>
            {product.highlights.map((line) => (
              <Stack component="li" key={line} direction="row" spacing="8px" sx={{ alignItems: 'flex-start' }}>
                <CheckRoundedIcon fontSize="small" sx={{ mt: '2px' }} aria-hidden />
                <Typography>{line}</Typography>
              </Stack>
            ))}
          </Stack>
        ) : null}
        {ingredients ? <DisclosureRow title={t('ecommStore.product.ingredients')}>{plainText(ingredients)}</DisclosureRow> : null}
        {product.feeding_guide ? (
          <DisclosureRow title={t('ecommStore.product.feedingGuide')}>
            <RichHtml html={product.feeding_guide} />
          </DisclosureRow>
        ) : null}
        {product.care_instructions ? (
          <DisclosureRow title={t('ecommStore.product.care')}>
            <RichHtml html={product.care_instructions} />
          </DisclosureRow>
        ) : null}
        {specs.length > 0 ? (
          <DisclosureRow title={t('ecommStore.product.specifications')}>
            <Box component="dl" sx={{ m: 0 }}>
              {specs.map((spec) => (
                <FactRow key={`${spec.label}:${spec.value}`} name={spec.label} text={spec.value} />
              ))}
            </Box>
          </DisclosureRow>
        ) : null}
        <StatedFacts product={product} />
      </Box>
    </Box>
  );
}
