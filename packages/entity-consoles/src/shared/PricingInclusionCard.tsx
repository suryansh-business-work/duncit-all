import { useMemo } from 'react';
import { Alert, Card, CardContent, Typography } from '@mui/material';
import { PricingInclusionForm, usePricingInclusionDefaults } from '@duncit/availability-calendar';
import { Loader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { PRICING_INCLUSION_COPY, type VenuePricingInclusion } from '@duncit/utils';
import { movedPricingInclusion } from './pricingInclusion';

export interface PricingInclusionCardProps {
  /** Whose switches these are: a venue's (Venues console) or a host's (Hosts console). */
  level: 'VENUE' | 'HOST';
  /** The record's stored switches; null or absent follows the level above. */
  own: Partial<VenuePricingInclusion>;
  /** Governance, as for the commission: without it the switches show but cannot move. */
  canGovern: boolean;
  saving: boolean;
  /** Writes the switches that moved; throws to show the error under the form. */
  onSave: (input: Partial<VenuePricingInclusion>) => Promise<unknown>;
  /** Prefixes every test id. */
  idPrefix: string;
}

/**
 * Venue offer pricing on a venue's or a host's own page: the two switches and
 * their Save, so staff set them without opening the whole record form. Partners
 * never see them. The form waits for Finance's defaults, which say what
 * "Follow…" means today, and only a switch that moved is sent.
 */
export default function PricingInclusionCard({
  level,
  own,
  canGovern,
  saving,
  onSave,
  idPrefix,
}: Readonly<PricingInclusionCardProps>) {
  const { t } = useTranslation();
  const { defaults, loading } = usePricingInclusionDefaults();
  // Keyed off the stored VALUES: a background refresh hands back a fresh record,
  // and a new object would reset the form and wipe an unsaved change.
  const gst = own.venue_gst_inclusive ?? null;
  const commission = own.venue_commission_inclusive ?? null;
  const stored = useMemo(() => ({ venue_gst_inclusive: gst, venue_commission_inclusive: commission }), [gst, commission]);

  const save = async (input: VenuePricingInclusion) => {
    const moved = movedPricingInclusion(input, stored);
    if (moved) await onSave(moved);
  };

  const body = () => {
    if (loading) return <Loader size={24} sx={{ py: 2 }} />;
    if (!defaults) return <Alert severity="error">{t(PRICING_INCLUSION_COPY.loadFailed)}</Alert>;
    return (
      <PricingInclusionForm
        level={level}
        own={stored}
        inherited={defaults}
        onSave={save}
        saving={saving}
        disabled={!canGovern}
        idPrefix={idPrefix}
      />
    );
  };

  return (
    <Card sx={{ maxWidth: 760 }} data-testid={`${idPrefix}-card`}>
      <CardContent>
        {body()}
        {!canGovern && (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1.5 }}>
            {t(PRICING_INCLUSION_COPY.staffOnly)}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
