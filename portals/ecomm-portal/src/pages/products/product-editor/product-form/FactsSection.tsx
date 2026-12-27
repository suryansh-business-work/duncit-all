import { Alert, Box, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { missingFactNames } from '../../product-facts';
import { PRODUCT_FACT_KEYS, type StoreProduct } from '../../queries';
import { TWO_COLUMNS } from './layout';
import type { ProductControl } from './product.types';

/** What the saved product still has to state, and what that means for it. */
function MissingFacts({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useTranslation();
  if (product.facts_missing.length === 0) return null;
  const key = product.status === 'PUBLISHED' ? 'missingLive' : 'missingDraft';
  return (
    <Alert severity="warning" data-testid="product-missing-facts">
      {t(`ecommPortal.productFacts.${key}`, { vars: { facts: missingFactNames(product, t) } })}
    </Alert>
  );
}

/** The facts the product page states: who sells and makes it, where it is from, how much is in it, and who to ask. */
export default function FactsSection({ control, product }: Readonly<{ control: ProductControl; product: StoreProduct | null }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('ecommPortal.productFacts.title')} subtitle={t('ecommPortal.productFacts.subtitle')}>
      <Stack spacing={2} data-testid="product-section-facts">
        {product && <MissingFacts product={product} />}
        <Box sx={TWO_COLUMNS}>
          {PRODUCT_FACT_KEYS.map((key) => (
            <RhfTextField
              key={key}
              control={control}
              name={`facts.${key}`}
              label={t(`ecommPortal.productFacts.${key}`)}
              hint={t(`ecommPortal.productFacts.${key}Hint`)}
              multiline
              data-testid={`product-fact-${key}`}
            />
          ))}
        </Box>
      </Stack>
    </SectionCard>
  );
}
