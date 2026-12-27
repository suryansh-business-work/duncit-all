import { Box, Stack, Typography } from '@mui/material';
import type { PodPlaceCharge } from '@duncit/utils';
import PlaceChargeTag from './PlaceChargeTag';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  charges: PodPlaceCharge[];
  currency?: string;
}

export default function PodPlaceChargesSection({ charges, currency = '\u20b9' }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!charges || charges.length === 0) {
    return (
      <Typography data-testid="pod-place-charges-empty" variant="body2" sx={{
        color: "text.secondary"
      }}>
        {t('mweb.podDetails.noVenueCharges')}
      </Typography>
    );
  }
  return (
    <Stack data-testid="pod-place-charges-section" divider={<Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />}>
      {charges.map((c, i) => {
        const chargeKey = `${c.label}-${i}`;
        return (
          <Stack
            key={chargeKey}
            data-testid={`pod-place-charge-${chargeKey}`}
            direction="row"
            sx={{
              alignItems: "flex-start",
              justifyContent: "space-between",
              py: 1
            }}>
            <Box sx={{ flex: 1, pr: 1 }}>
              <Typography variant="body2" sx={{
                fontWeight: 500
              }}>
                {c.label}
              </Typography>
              <PlaceChargeTag charge={c} />
              {c.note && (
                <Typography variant="caption" sx={{
                  color: "text.secondary"
                }}>
                  {c.note}
                </Typography>
              )}
            </Box>
            <Typography variant="body2" sx={{
              fontWeight: 600
            }}>
              {currency}
              {c.amount}
            </Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}
