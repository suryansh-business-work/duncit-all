import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack } from 'tamagui';
import { agreementStateKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { InfoRowList, type InfoRowProps } from '@/components/pod-pending/InfoRow';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VenueAgreementFieldsFragment } from '@/graphql/venue-offer';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { fireAndForget } from '@/utils/fire-and-forget';
import { offerMoney } from './offer-format';
import { OfferPayoutView } from './OfferPayoutView';

/** A booking's agreement as the reader's side reads it (`MobileVenueAgreementFields`). */
export type VenueAgreement = ResultOf<typeof VenueAgreementFieldsFragment>;

interface Props {
  agreement: VenueAgreement;
  testID?: string;
}

/** The state line's colour: going ahead, cancelled, or still waiting / booked. */
const STATE_COLOR: Readonly<Record<string, string>> = {
  CONFIRMED: '$success',
  CANCELLED: '$danger',
};

/** The key numbers, few and plain: the venue's cost, the ticket, the paid guests and the cutoff. */
function agreementRows(agreement: VenueAgreement, t: Translate, cutoff: string): InfoRowProps[] {
  const rows: InfoRowProps[] = [
    {
      icon: 'storefront',
      label: t('availability.agreement.venueCost'),
      value: offerMoney(agreement.venue_total),
      testID: 'venue-agreement-venue-cost',
    },
  ];
  if (agreement.ticket_price > 0) {
    rows.push({
      icon: 'confirmation-number',
      label: t('availability.agreement.ticket'),
      value: offerMoney(agreement.ticket_price),
      testID: 'venue-agreement-ticket',
    });
  }
  rows.push({
    icon: 'groups',
    label: t('availability.agreement.guests'),
    value: t('availability.agreement.guestsRange', {
      vars: { min: agreement.confirm_at_paid_guests, max: agreement.max_paid_guests },
    }),
    testID: 'venue-agreement-guests',
  });
  if (cutoff) {
    rows.push({
      icon: 'schedule',
      label: t('availability.agreement.cutoff'),
      value: cutoff,
      testID: 'venue-agreement-cutoff',
    });
  }
  return rows;
}

/** The go-ahead rule in one line: the minimum and the cutoff, or that the pod runs with anyone. */
function ruleText(agreement: VenueAgreement, t: Translate, cutoff: string): string {
  const count = agreement.min_paid_guests;
  if (!count) return t('availability.agreement.noRule');
  return cutoff
    ? t('availability.agreement.rule', { vars: { count, cutoff } })
    : t('availability.agreement.confirmsAt', { vars: { count } });
}

/** "✓ Host agreed" / "✓ Venue agreed". */
function Agreed({ label }: Readonly<{ label: string }>) {
  const { success } = useThemeColors();
  return (
    <XStack gap={4} alignItems="center">
      <MaterialIcons name="check-circle" size={18} color={success} aria-hidden />
      <Text fontSize={13} fontWeight="700" color="$color">
        {label}
      </Text>
    </XStack>
  );
}

/**
 * "Terms agreed": once host and venue agreed, both ticks, the agreement's
 * number, the key numbers, the go-ahead rule, the reader's own payout (only
 * they see it), where it stands now, and the signed contract to open. The
 * server returns only the reader's side. mWeb twin: VenueAgreementCard.
 */
export function VenueAgreementCard({
  agreement,
  testID = 'venue-agreement-card',
}: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { success, onPrimary } = useThemeColors();
  const cutoff = agreement.booking_cutoff_at ? fmt.formatDateTime(agreement.booking_cutoff_at) : '';
  const payout = {
    min: { paid_guests: agreement.confirm_at_paid_guests, amount: agreement.payout_min },
    max: { paid_guests: agreement.max_paid_guests, amount: agreement.payout_max },
  };

  return (
    <SurfaceCard testID={testID} gap={12}>
      <XStack gap={8} alignItems="center">
        <MaterialIcons name="verified" size={22} color={success} aria-hidden />
        <Text flex={1} role="heading" fontSize={16} fontWeight="800" color="$color">
          {t('availability.agreement.title')}
        </Text>
      </XStack>
      <XStack gap={16} flexWrap="wrap">
        <Agreed label={t('availability.agreement.hostAgreed')} />
        <Agreed label={t('availability.agreement.venueAgreed')} />
      </XStack>
      {agreement.auto_accepted ? (
        <Text fontSize={13} color="$muted" testID={`${testID}-auto`}>
          {t('availability.agreement.autoAccepted')}
        </Text>
      ) : null}
      <Text fontSize={12} color="$muted">
        {t('availability.agreement.number', { vars: { no: agreement.agreement_no } })}
      </Text>
      <InfoRowList rows={agreementRows(agreement, t, cutoff)} />
      <Text fontSize={14} fontWeight="600" color="$color" testID={`${testID}-rule`}>
        {ruleText(agreement, t, cutoff)}
      </Text>
      <OfferPayoutView payout={payout} testID={`${testID}-payout`} />
      <Text
        role="status"
        fontSize={14}
        fontWeight="700"
        color={STATE_COLOR[agreement.outcome ?? ''] ?? '$muted'}
        testID={`${testID}-state`}
      >
        {t(agreementStateKey(agreement))}
      </Text>
      {agreement.pdf_url ? (
        <DuncitButton
          testID={`${testID}-pdf`}
          label={t('availability.agreement.viewPdf')}
          onPress={() => fireAndForget(Linking.openURL(agreement.pdf_url))}
          size="lg"
          icon={<MaterialIcons name="picture-as-pdf" size={18} color={onPrimary} />}
          fullWidth
        />
      ) : null}
      <Text fontSize={12} color="$muted" textAlign="center">
        {t('availability.agreement.sent')}
      </Text>
    </SurfaceCard>
  );
}
