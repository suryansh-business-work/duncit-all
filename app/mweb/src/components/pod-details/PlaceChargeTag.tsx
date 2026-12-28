import { Typography } from '@mui/material';
import { placeChargeTagKey, type PodPlaceCharge } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/** Who pays a venue charge, in words. Nothing while the host has not said.
 * Native twin: components/details/PlaceChargeTag. */
export default function PlaceChargeTag({ charge }: Readonly<{ charge: Pick<PodPlaceCharge, 'is_mandatory'> }>) {
  const { t } = useTranslation();
  const key = placeChargeTagKey(charge);
  if (!key) return null;
  return (
    <Typography
      variant="caption"
      data-testid="place-charge-tag"
      sx={{ display: 'block', fontWeight: 600, color: charge.is_mandatory ? 'text.primary' : 'text.secondary' }}
    >
      {t(key)}
    </Typography>
  );
}
