import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { PodPlaceCharge } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import type { PodDetail } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { type HostPerson } from './AttendeesSection';
import { PlaceChargeTag } from './PlaceChargeTag';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { TEXT_TARGET } from '@/utils/hit-slop';

export { AttendeesSection, buildAttendeePeople, buildHostPeople } from './AttendeesSection';

/** What the pod offers (or its perks), two to a row: a check on a tile beside
 * the words. */
export function ChipList({ items, tint }: Readonly<{ items: string[]; tint: string }>) {
  return (
    <XStack flexWrap="wrap" rowGap={16}>
      {items.map((item) => (
        <XStack key={item} width="50%" alignItems="center" gap={12} paddingRight={8}>
          <YStack
            width={48}
            height={48}
            borderRadius={16}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$surface"
          >
            <MaterialIcons name="check" size={24} color={tint} />
          </YStack>
          <Text flex={1} fontSize={14} lineHeight={20} fontWeight="500" color="$color">
            {item}
          </Text>
        </XStack>
      ))}
    </XStack>
  );
}

/** About text longer than this starts folded, with "Read more". */
const ABOUT_FOLD = 200;
const FOLDED_LINES = 4;

/** About — description + extra info (or a placeholder). */
export function AboutSection({ pod }: Readonly<{ pod: PodDetail }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const text = [pod.pod_description, pod.pod_info].filter(Boolean).join('\n\n');
  const long = text.length > ABOUT_FOLD;
  return (
    <YStack gap={8}>
      <Text
        testID="pod-about-text"
        fontSize={16}
        lineHeight={24}
        color="$muted"
        numberOfLines={long && !open ? FOLDED_LINES : undefined}
      >
        {text || t('mweb.podDetails.aboutEmpty')}
      </Text>
      {long ? (
        <Text
          testID="pod-about-toggle"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onPress={() => setOpen((value) => !value)}
          pressStyle={PRESS_STYLE.inline}
          fontSize={14}
          lineHeight={24}
          fontWeight="600"
          color="$accent"
          paddingVertical={TEXT_TARGET.paddingVertical}
        >
          {open ? t('mweb.podDetails.showLess') : t('mweb.podDetails.readMore')}
        </Text>
      ) : null}
    </YStack>
  );
}

/** One tappable host row — avatar + name → opens the host's public profile. */
function HostRow({
  host,
  onOpenProfile,
}: Readonly<{ host: HostPerson; onOpenProfile: (userId: string) => void }>) {
  const { t } = useTranslation();
  const name = host.full_name || t('mweb.podDetails.host');
  return (
    <XStack
      testID={`host-row-${host.user_id}`}
      role="button"
      tabIndex={0}
      aria-label={t('mweb.podDetails.viewProfileOf', { vars: { name } })}
      onPress={() => onOpenProfile(host.user_id)}
      alignItems="center"
      gap={16}
      pressStyle={PRESS_STYLE.row}
    >
      <YStack
        width={56}
        height={56}
        borderRadius={28}
        overflow="hidden"
        backgroundColor="$soft"
        alignItems="center"
        justifyContent="center"
      >
        {host.profile_photo ? (
          <AppImage source={{ uri: host.profile_photo }} style={{ width: 56, height: 56 }} />
        ) : (
          <Text fontSize={20} fontWeight="600" color="$color">
            {(host.full_name?.[0] ?? 'H').toUpperCase()}
          </Text>
        )}
      </YStack>
      <YStack flex={1} minWidth={0}>
        <Text fontSize={16} lineHeight={24} fontWeight="600" color="$color" numberOfLines={1}>
          {name}
        </Text>
        <Text fontSize={13} lineHeight={20} color="$muted">
          {t('mweb.podDetails.host')}
        </Text>
      </YStack>
      {/* Looks like a button; the whole row is the one that is pressed. */}
      <XStack
        height={40}
        alignItems="center"
        paddingHorizontal={16}
        borderRadius={999}
        backgroundColor="$soft"
      >
        <Text fontSize={14} fontWeight="600" color="$accent">
          {t('mweb.podDetails.view')}
        </Text>
      </XStack>
    </XStack>
  );
}

/** Hosts — one tappable row per host (name + photo) opening their profile. */
export function HostsSection({
  hosts,
  onOpenProfile,
}: Readonly<{ hosts: HostPerson[]; onOpenProfile: (userId: string) => void }>) {
  const { t } = useTranslation();
  if (hosts.length === 0)
    return (
      <Text fontSize={13} color="$muted">
        {t('mweb.podDetails.hostsEmpty')}
      </Text>
    );
  return (
    <YStack gap={16}>
      {hosts.map((host) => (
        <HostRow key={host.user_id} host={host} onOpenProfile={onOpenProfile} />
      ))}
    </YStack>
  );
}

/** Place charges — label · ₹amount (+ note). */
export function ChargesSection({
  charges,
}: Readonly<{
  charges: PodPlaceCharge[];
}>) {
  return (
    <YStack gap={8}>
      {charges.map((c) => (
        <XStack key={c.label} alignItems="center" justifyContent="space-between" gap={8}>
          <YStack flex={1}>
            <Text fontSize={13.5} fontWeight="700" color="$color">
              {c.label}
            </Text>
            <PlaceChargeTag charge={c} />
            {c.note ? (
              <Text fontSize={11.5} color="$muted">
                {c.note}
              </Text>
            ) : null}
          </YStack>
          <Text fontSize={13.5} fontWeight="700" color="$color">
            ₹{c.amount}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
