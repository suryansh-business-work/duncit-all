import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import SectionHeader from '../../components/SectionHeader';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import FoodItemPrice from './food/FoodItemPrice';
import FoodRunningOrders from './food/FoodRunningOrders';
import type { PublicVenue } from './queries';

/** How many dishes the rail shows; "Full menu" has the rest. */
const PREVIEW = 6;

/** A taste of the menu on the venue page — any order still running, then a
 * rail of dishes that opens the full menu. Native twin: details/venue/VenueFoodPreview. */
export default function VenueFoodPreview({ venue, onOpen }: Readonly<{ venue: PublicVenue; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { currency } = usePricing();

  return (
    <Stack spacing={1.5} data-testid="venue-food-preview">
      <SectionHeader
        testId="venue-food-preview-header"
        title={t('mweb.venueFood.menuTitle')}
        actionLabel={t('mweb.venueDetailsPage.fullMenu')}
        onAction={onOpen}
      />
      <FoodRunningOrders venueId={venue.id} />
      <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 0.5 }}>
        {venue.food_menu.filter((dish) => dish.is_available).slice(0, PREVIEW).map((dish) => (
          <ButtonBase
            key={dish.id}
            data-testid={`venue-food-preview-${dish.id}`}
            onClick={onOpen}
            sx={{ width: 150, flexShrink: 0, display: 'block', textAlign: 'left', borderRadius: `${radii.xs}px` }}
          >
            {dish.images[0] && (
              <Box component="img" src={dish.images[0]} alt="" loading="lazy" sx={{ width: 150, height: 102, objectFit: 'cover', borderRadius: `${radii.xs}px`, display: 'block', mb: 1 }} />
            )}
            <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
              {dish.name}
            </Typography>
            <FoodItemPrice item={dish} currency={currency} />
          </ButtonBase>
        ))}
      </Box>
    </Stack>
  );
}
