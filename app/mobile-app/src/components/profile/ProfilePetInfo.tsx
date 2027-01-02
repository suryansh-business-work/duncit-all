import { Text, YStack } from 'tamagui';

import type { ProfileMe } from '@/hooks/useProfile';

/** The pet on the profile: name, what it is and its bio. */
export function ProfilePetInfo({ pet }: Readonly<{ pet: NonNullable<ProfileMe['pet_profile']> }>) {
  return (
    <YStack gap={4} paddingBottom={16}>
      <Text fontSize={16} fontWeight="700" color="$color">
        {pet.name}
      </Text>
      <Text fontSize={13} color="$muted">
        {[pet.species, pet.breed, pet.age ? `${pet.age} yrs` : null].filter(Boolean).join(' · ')}
      </Text>
      {pet.bio ? (
        <Text fontSize={14} color="$color">
          {pet.bio}
        </Text>
      ) : null}
    </YStack>
  );
}
