import { useFormContext, useWatch } from 'react-hook-form';
import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { Registry } from '../../website-experience/types';
import VariantCard from './VariantCard';
import { VARIANT_KEYS, weightsTotal, type CampaignFormValues, type VariantValues } from './website-campaign.types';

const ALL_VISITORS = 100;

/** Every variant the same share, what is left over with the control, and the letters in order. */
export function evenly(variants: readonly VariantValues[]): VariantValues[] {
  const share = Math.floor(ALL_VISITORS / variants.length);
  const rest = ALL_VISITORS - share * variants.length;
  return variants.map((variant, index) => ({ ...variant, key: VARIANT_KEYS[index], weight: String(index === 0 ? share + rest : share) }));
}

/** An A/B test: the campaign as it is beside up to three versions of it, each with its share of visitors. */
export default function VariantsSection({ registry }: Readonly<{ registry: Registry }>) {
  const { t } = useTranslation();
  const { control, setValue, getFieldState, formState } = useFormContext<CampaignFormValues>();
  const variants = useWatch({ control, name: 'variants' });
  const { error } = getFieldState('variants', formState);
  const message = error?.root?.message;
  const commit = (next: readonly VariantValues[]) => setValue('variants', [...next], { shouldDirty: true });

  const blank = (index: number): VariantValues => ({
    key: VARIANT_KEYS[index],
    name: index === 0 ? t('marketing.websiteCampaigns.variant.controlName') : t('marketing.websiteCampaigns.variant.newName', { vars: { key: VARIANT_KEYS[index] } }),
    weight: '',
    overrides: [],
  });
  const add = () => commit(evenly([...variants, ...(variants.length === 0 ? [blank(0), blank(1)] : [blank(variants.length)])]));
  // A test of one is none.
  const remove = (index: number) => commit(variants.length > 2 ? evenly(variants.filter((_one, position) => position !== index)) : []);

  return (
    <SectionCard
      title={t('marketing.websiteCampaigns.variant.section')}
      subtitle={t('marketing.websiteCampaigns.variant.sectionText')}
      action={
        variants.length > 0 && (
          <DuncitButton size="small" color="error" onClick={() => commit([])}>
            {t('marketing.websiteCampaigns.variant.stop')}
          </DuncitButton>
        )
      }
    >
      <Stack spacing={2}>
        {message && <Alert severity="error">{message}</Alert>}
        {variants.map((variant, index) => (
          <VariantCard key={variant.key} index={index} registry={registry} onRemove={() => remove(index)} />
        ))}
        {variants.length > 0 && (
          <Typography variant="body2" aria-live="polite">
            {t('marketing.websiteCampaigns.variant.total', { vars: { total: String(weightsTotal(variants)) } })}
          </Typography>
        )}
        {variants.length < VARIANT_KEYS.length && (
          <DuncitButton variant="outlined" startIcon={variants.length === 0 ? <ScienceOutlinedIcon /> : <AddIcon />} onClick={add} sx={{ alignSelf: 'flex-start' }}>
            {t(variants.length === 0 ? 'marketing.websiteCampaigns.variant.start' : 'marketing.websiteCampaigns.variant.add')}
          </DuncitButton>
        )}
      </Stack>
    </SectionCard>
  );
}
