import { Text, XStack, YStack } from 'tamagui';
import {
  venueCategoryPaths,
  venueReviewLines,
  type RegisterVenueValues,
} from '@duncit/forms/schemas';

import { useTranslation } from '@/hooks/useTranslation';

/** One answer; a dash where nothing is given yet, so a gap is seen before submitting. */
function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <XStack justifyContent="space-between" alignItems="flex-start" gap={16}>
      <Text fontSize={13} color="$muted">
        {label}
      </Text>
      <Text fontSize={13} fontWeight="600" color="$color" flexShrink={1} textAlign="right">
        {value || '—'}
      </Text>
    </XStack>
  );
}

/** Everything that will be sent, before it is. Web twin: ReviewSection. */
export function ReviewSection({ values }: Readonly<{ values: RegisterVenueValues }>) {
  const { t } = useTranslation();
  const lines = venueReviewLines(values, t);
  const categories = venueCategoryPaths(values.venue_categories);
  const groups: { id: string; rows: [string, string][] }[] = [
    {
      id: 'venue',
      rows: [
        [t('partners.registerVenuePage.venueName'), values.venue_name],
        [t('partners.registerVenuePage.venueType'), values.venue_type],
        [
          t(
            categories.length > 1
              ? 'partners.registerVenuePage.categories'
              : 'partners.common.category',
          ),
          categories.join('\n'),
        ],
        [t('partners.common.address'), lines.address],
      ],
    },
    {
      id: 'capacity',
      rows: [
        [t('partners.registerVenuePage.totalCapacity'), lines.capacity],
        [t('partners.registerVenuePage.food'), lines.food],
      ],
    },
    {
      id: 'documents',
      rows: [
        [t('partners.registerVenuePage.documents'), lines.documents],
        ['GSTIN', values.has_gstin ? values.gstin : ''],
        [
          t('shell.venueTax.category'),
          values.tax_category ? t(`shell.venueTax.categories.${values.tax_category}`) : '',
        ],
        ['PAN', values.has_pan ? values.pan : ''],
      ],
    },
    {
      id: 'owner',
      rows: [
        [t('partners.registerVenuePage.owner'), values.owner_name],
        [t('partners.registerVenuePage.ownerEmail'), values.owner_email],
        [t('partners.registerVenuePage.ownerPhone'), values.owner_phone],
      ],
    },
    {
      id: 'payout',
      rows: [
        [t('partners.registerVenuePage.payoutMethod'), values.payout_method],
        [t('partners.registerVenuePage.accountHolderName'), values.account_holder_name],
        [t('partners.registerVenuePage.payoutDetails'), lines.payout],
      ],
    },
  ];
  return (
    <YStack gap={16} testID="register-venue-review">
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('partners.registerVenuePage.reviewTitle')}
      </Text>
      {groups.map(({ id, rows }) => (
        <YStack key={id} gap={10} paddingTop={14} borderTopWidth={1} borderColor="$borderColor">
          {rows.map(([label, value]) => (
            <Line key={label} label={label} value={value} />
          ))}
        </YStack>
      ))}
      <Text fontSize={12} color="$muted">
        {t('partners.registerVenuePage.hints.review')}
      </Text>
    </YStack>
  );
}
