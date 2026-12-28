import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import RhfMultiSelect from '../../../../../components/form/RhfMultiSelect';
import { useSchemaForm } from '../../../../../components/form/useSchemaForm';
import { STORE_FACETS } from '../../../../../queries/taxonomy';
import { makeVariantGridSchema, toAxes, toVariantGridValues, type VariantGridValues } from './variant-grid.types';
import type { Axis } from './variant-rows';

interface VariantGridProps {
  /** What the product's versions differ by already. */
  axes: Axis[];
  onBuild: (axes: Axis[]) => void;
}

const GRID_SX = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' }, columnGap: 1.5, rowGap: 0.5 } as const;

/** Suggests the colours and sizes the store's own filters already know. */
function useKnownValues() {
  const facets = useQuery(STORE_FACETS, { fetchPolicy: 'cache-and-network' }).data?.storeAdminFacets ?? [];
  return (name: string) => (facets.find((f) => f.source === 'VARIANTS' && f.name.toLowerCase() === name.trim().toLowerCase())?.options ?? []).map((o) => ({ value: o.label, label: o.label }));
}

/** Colours and sizes in, one version for each pairing out: only the ones not listed yet are added. */
export default function VariantGridForm({ axes, onBuild }: Readonly<VariantGridProps>) {
  const { t } = useTranslation();
  const { form } = useSchemaForm<VariantGridValues>(
    makeVariantGridSchema,
    toVariantGridValues(axes, { colour: t('ecommPortal.productEditor.gridColour'), size: t('ecommPortal.productEditor.gridSize') }),
  );
  const { control, handleSubmit, watch } = form;
  const known = useKnownValues();
  const rows = [
    { name: 'first_name', values: 'first_values', at: watch('first_name') },
    { name: 'second_name', values: 'second_values', at: watch('second_name') },
  ] as const;
  return (
    <Stack spacing={1} role="group" aria-label={t('ecommPortal.productEditor.grid')} data-testid="variant-grid">
      <Typography component="h3" variant="subtitle2">
        {t('ecommPortal.productEditor.grid')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('ecommPortal.productEditor.gridHint')}
      </Typography>
      <Box sx={GRID_SX}>
        {rows.map((row) => (
          <Box key={row.name} sx={{ display: 'contents' }}>
            <RhfTextField control={control} name={row.name} label={t('ecommPortal.productEditor.gridName')} data-testid={`variant-grid-${row.name}`} />
            <RhfMultiSelect
              control={control}
              name={row.values}
              label={t('ecommPortal.productEditor.gridValues', { vars: { name: row.at } })}
              options={known(row.at)}
              hint={t('ecommPortal.productEditor.gridValuesHint')}
              freeSolo
              testId={`variant-grid-${row.values}`}
            />
          </Box>
        ))}
      </Box>
      <DuncitButton variant="outlined" onClick={handleSubmit((values) => onBuild(toAxes(values)))} sx={{ alignSelf: 'flex-start' }} data-testid="variant-grid-build">
        {t('ecommPortal.productEditor.gridBuild')}
      </DuncitButton>
    </Stack>
  );
}
