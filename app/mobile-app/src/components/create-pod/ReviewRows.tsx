import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  createPodScreenCopy,
  createPodSendsOffer,
  formatStatementMoney,
  isFreeVenueOfferModel,
  isOwnVenuePod,
  isVenueOfferModel,
  meetingPlatformName,
  venueOfferModelKey,
  type CreatePodScreen,
} from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodClub, CreatePodForm, CreatePodVenue } from './create-pod.types';

interface Props {
  form: CreatePodForm;
  clubs: readonly CreatePodClub[];
  venues: readonly CreatePodVenue[];
  currencySymbol: string;
  onEdit: (screen: CreatePodScreen) => void;
}

interface Row {
  screen: CreatePodScreen;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  value: string;
}

/** Review's other answers, one line each with its own way back: the club, where
 * it happens, the venue offer, the ticket and the pod's name. A blank answer
 * draws no line. mWeb twin: ReviewRows. */
export function ReviewRows({ form, clubs, venues, currencySymbol, onEdit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const values = form.watch();
  const money = (amount: number) => formatStatementMoney(amount, currencySymbol);
  const virtual = values.pod_mode === 'VIRTUAL';
  const venue = venues.find((entry) => entry.id === values.venue_id);
  const model = values.venue_offer_model;
  const rate = isFreeVenueOfferModel(model) ? '' : money(Number(values.venue_offer_rate) || 0);
  const offer =
    createPodSendsOffer(values) && isVenueOfferModel(model)
      ? [t(venueOfferModelKey(model)), rate].filter(Boolean).join(' · ')
      : '';
  const ticket =
    values.pod_type === 'FREE'
      ? t('mweb.createPod.summaryFree')
      : money(Number(values.pod_amount_text) || 0);
  const physicalPlace = isOwnVenuePod(values)
    ? values.own_venue_name.trim()
    : [venue?.venue_name, values.venue_space_label].filter(Boolean).join(' · ');
  const rows: Row[] = [
    {
      screen: 'place',
      icon: 'groups',
      value: clubs.find((club) => club.id === values.club_id)?.club_name ?? '',
    },
    {
      screen: 'venue',
      icon: virtual ? 'videocam' : 'storefront',
      value: virtual ? meetingPlatformName(values.meeting_platform) : physicalPlace,
    },
    { screen: 'offer', icon: 'handshake', value: offer },
    { screen: 'ticket', icon: 'confirmation-number', value: ticket },
    { screen: 'page', icon: 'article', value: values.pod_title.trim() },
  ];

  return (
    <SurfaceCard testID="create-pod-review-rows" gap={0}>
      {rows
        .filter((row) => row.value)
        .map((row) => {
          const name = t(createPodScreenCopy(row.screen, values.pod_mode).name);
          return (
            <XStack key={row.screen} alignItems="center" gap={12} minHeight={52}>
              <YStack width={40} alignItems="center">
                <MaterialIcons name={row.icon} size={20} color={primary} aria-hidden />
              </YStack>
              <YStack flex={1}>
                <Text fontSize={12} color="$muted">
                  {name}
                </Text>
                <Text fontSize={14} fontWeight="600" color="$color" numberOfLines={1}>
                  {row.value}
                </Text>
              </YStack>
              <XStack
                testID={`create-pod-review-edit-${row.screen}`}
                tabIndex={0}
                role="button"
                aria-label={`${t('mweb.createPod.summaryEdit')} ${name}`}
                onPress={() => onEdit(row.screen)}
                minHeight={44}
                paddingHorizontal={8}
                alignItems="center"
                pressStyle={PRESS_STYLE.control}
              >
                <Text fontSize={13} fontWeight="600" color="$accent">
                  {t('mweb.createPod.summaryEdit')}
                </Text>
              </XStack>
            </XStack>
          );
        })}
    </SurfaceCard>
  );
}
