import { Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import {
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_SWITCHES,
  pricingInclusionValueKey,
  type VenuePricingInclusion,
} from '@duncit/utils';

interface Props {
  /** The venue's or host's own switches; null / absent = following the level above. */
  own: Partial<VenuePricingInclusion> | null | undefined;
  level: 'VENUE' | 'HOST';
}

/**
 * A venue's or a host's venue-offer pricing switches, read-only, under the
 * commission a reviewer sets — whether offered prices include the venue's GST
 * and Duncit's commission, or follow the level above. They are edited in the
 * Venues and Hosts consoles, never here.
 */
export default function PricingInclusionLine({ own, level }: Readonly<Props>) {
  const { t } = useTranslation();
  const parts = PRICING_INCLUSION_SWITCHES.map(
    (sw) => `${t(sw.shortKey)}: ${t(pricingInclusionValueKey(own?.[sw.key], level))}`,
  );
  return (
    <Typography
      variant="caption"
      data-testid={`${level.toLowerCase()}-pricing-inclusion-line`}
      sx={{ color: 'text.secondary', display: 'block', mt: 1 }}
    >
      {`${t(PRICING_INCLUSION_COPY.title)} — ${parts.join(' · ')}`}
    </Typography>
  );
}
