import { useState } from 'react';
import { Input, Text, YStack } from 'tamagui';
import { OWN_VENUE_LIMITS, GOOGLE_MAPS_ATTRIBUTION } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FieldLabel } from '@/components/Field';
import { HostVenuePlaceSearchDocument } from '@/graphql/own-venue';
import { useSettledQuery } from '@/hooks/useSettledQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

interface Props {
  locationId: string;
  sessionToken: string;
  /** A suggestion was picked; `typed` is what the host wrote to find it. */
  onPick: (placeId: string, typed: string) => void;
}

/** Google's suggestions for the venue the host is typing, with the attribution
 * Google requires. Only the picked place's id is kept. mWeb twin. */
export function OwnVenuePlaceSearch({ locationId, sessionToken, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  // What a pick wrote into the box: it is not searched again.
  const [picked, setPicked] = useState('');
  const query = text.trim();
  const asks = query.length >= OWN_VENUE_LIMITS.searchMin && text !== picked;
  const { result, error, isLoading } = useSettledQuery(
    asks ? { query, session_token: sessionToken, location_id: locationId || null } : null,
    (vars) =>
      graphqlRequest(HostVenuePlaceSearchDocument, vars, { auth: true }).then(
        (res) => res.hostVenuePlaceSearch,
      ),
    t('mweb.createPod.ownVenue.searchUnavailable'),
    'OwnVenuePlaceSearch',
  );
  const label = t('mweb.createPod.ownVenue.search');

  return (
    <YStack gap={8}>
      <FieldLabel label={label} testID="own-venue-search" />
      <Input
        testID="own-venue-search"
        size="$4"
        backgroundColor="$surface"
        color="$color"
        borderColor="$borderColor"
        value={text}
        onChangeText={setText}
        aria-label={label}
      />
      {(result ?? []).map((option) => (
        <YStack
          key={option.place_id}
          testID={`own-venue-option-${option.place_id}`}
          tabIndex={0}
          role="button"
          minHeight={44}
          paddingVertical={8}
          paddingHorizontal={12}
          borderRadius={12}
          backgroundColor="$surface"
          pressStyle={PRESS_STYLE.control}
          onPress={() => {
            setText(option.primary_text);
            setPicked(option.primary_text);
            onPick(option.place_id, query);
          }}
        >
          <Text fontSize={14} color="$color">
            {option.primary_text}
          </Text>
          <Text fontSize={12} color="$muted">
            {option.secondary_text}
          </Text>
        </YStack>
      ))}
      {asks && !isLoading && result?.length === 0 ? (
        <Text fontSize={12} color="$muted">
          {t('mweb.createPod.ownVenue.noResults')}
        </Text>
      ) : null}
      {/* Google's attribution: its own name, never translated. */}
      <Text fontSize={11} color="$muted" textAlign="right">
        {GOOGLE_MAPS_ATTRIBUTION}
      </Text>
      {error ? (
        <Text role="status" fontSize={12} color="$muted">
          {t('mweb.createPod.ownVenue.searchUnavailable')}
        </Text>
      ) : null}
    </YStack>
  );
}
