import { Alert, Divider, Stack, Typography } from '@mui/material';
import type { Control, FieldValues } from 'react-hook-form';
import { PricingInclusionFields, usePricingInclusionDefaults } from '@duncit/availability-calendar';
import { Loader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { PRICING_INCLUSION_COPY, PRICING_INCLUSION_INTRO_KEY } from '@duncit/utils';

export interface PricingInclusionSectionProps<T extends FieldValues> {
  control: Control<T>;
  /** Whose switches these are: a venue's (Venues console) or a host's (Hosts console). */
  level: 'VENUE' | 'HOST';
  /** Governance, as for the commission beside it: without it the switches show but cannot move. */
  canGovern: boolean;
  /** Prefixes every test id. */
  idPrefix: string;
}

/**
 * The venue-offer pricing switches beside a venue's or a host's commission —
 * whether an offered price already includes the venue's GST and Duncit's
 * commission, or has them added on top. The form holds them under
 * `pricing_inclusion` (@duncit/utils `PricingInclusionFormValues`); the editor
 * saves them with the rest of the record, and only when they moved. The
 * switches wait for Finance's defaults, which say what "Follow…" means today.
 */
export default function PricingInclusionSection<T extends FieldValues>({
  control,
  level,
  canGovern,
  idPrefix,
}: Readonly<PricingInclusionSectionProps<T>>) {
  const { t } = useTranslation();
  const { defaults, loading } = usePricingInclusionDefaults();

  const body = () => {
    if (loading) return <Loader size={24} sx={{ py: 1 }} />;
    if (!defaults) return <Alert severity="error">{t(PRICING_INCLUSION_COPY.loadFailed)}</Alert>;
    return (
      <PricingInclusionFields
        control={control}
        level={level}
        inherited={defaults}
        prefix="pricing_inclusion"
        idPrefix={idPrefix}
        disabled={!canGovern}
      />
    );
  };

  return (
    <Stack spacing={1} data-testid={idPrefix}>
      <Divider />
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 800 }}>
        {t(PRICING_INCLUSION_COPY.title)}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t(PRICING_INCLUSION_INTRO_KEY[level])}
      </Typography>
      {body()}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t(PRICING_INCLUSION_COPY.appliesNote)}
      </Typography>
    </Stack>
  );
}
